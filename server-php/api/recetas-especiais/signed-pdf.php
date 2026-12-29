<?php
/**
 * GET /api/recetas-especiais/{id}/signed-pdf
 * Genera el PDF de la Receita de Controle Especial (mismo layout de cajas
 * que RECEITA DE CONTROLE ESPECIAL.pdf de referencia: título+Nº, EMITENTE +
 * PACIENTE lado a lado, PRESCRIÇÃO) y lo firma digitalmente (PAdES) con el
 * certificado del médico — mismo patrón de un solo paso que
 * api/atestados/signed-pdf.php (TCPDF desde cero, sin captura del navegador).
 *
 * El pie legal (ICP-Brasil + QR de verificación) usa el mismo texto y
 * verificación propios de la app (drawSignatureFooter/drawQrVerificationBox)
 * en vez de las referencias a la plataforma Mevo / registro ANVISA-SNCR que
 * trae el PDF de origen — esta app no forma parte de esos sistemas.
 */
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/cors.php';
require_once __DIR__ . '/../../middleware/auth.php';
require_once __DIR__ . '/../../lib/signing.php';
require_once __DIR__ . '/../../lib/doctor.php';
require_once __DIR__ . '/../../lib/orderWatermarkPdf.php';

setCorsHeaders();

header_register_callback(function () {
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
});

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Content-Type: application/json');
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido.']);
    exit;
}

requireAuth();

$path     = trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
$parts    = explode('/', $path);
$idx      = array_search('recetas-especiais', $parts);
$recetaId = ($idx !== false && isset($parts[$idx + 1])) ? $parts[$idx + 1] : null;

if (!$recetaId) {
    header('Content-Type: application/json');
    http_response_code(400);
    echo json_encode(['error' => 'ID de receita no especificado.']);
    exit;
}

$pdo  = getDB();
$stmt = $pdo->prepare('
    SELECT r.*, p.name AS patient_name, p.identity_card AS patient_identity_card
    FROM recetas_especiais r
    JOIN patients p ON p.id = r.patient_id
    WHERE r.id = ?
');
$stmt->execute([$recetaId]);
$r = $stmt->fetch();

if (!$r) {
    header('Content-Type: application/json');
    http_response_code(404);
    echo json_encode(['error' => 'Receita não encontrada.']);
    exit;
}

resolveVerificationUrl($pdo, 'recetas_especiais', 'recetas-especiais', $recetaId, $r, 'signed_at');

// "2 vias" (1 para o paciente, 1 para a farmácia reter) — pedido explícito
// do usuário para Receita de Controle Especial. Allow-list estricta (1 o 2):
// es la misma opción del checkbox "Imprimir 2 vias" del formulário, nunca
// debería llegar otro valor, pero no hay que confiar en el query string.
$vias = isset($_GET['vias'])
    ? ((int) $_GET['vias'] === 2 ? 2 : 1)
    : (!empty($r['via2']) ? 2 : 1);

$INK       = [20, 26, 34];
$SECONDARY = [79, 90, 104];
$ACCENT    = [30, 74, 92];   // #1E4A5C
$HEADER_BG = [244, 246, 248];
$BORDER    = [213, 218, 225];

// ------------------------------------------------------------------
// PDF con TCPDF + firma digital
// ------------------------------------------------------------------
class ControlledPrescriptionPdf extends TCPDF {
    public ?string $clinicLogo = null;
    public ?array $clinicLogoDimensions = null;
    public string $clinicLogoType = '';
    public bool $continuation = false;
    public float $watermarkOpacity = 0.06;

    public function Header() {
        if ($this->clinicLogoDimensions === null) return;

        [$width, $height] = $this->clinicLogoDimensions;
        $scale = min(140 / $width, 160 / $height);
        $watermarkW = $width * $scale;
        $watermarkH = $height * $scale;
        $this->SetAlpha($this->watermarkOpacity);
        $this->Image('@' . $this->clinicLogo, ($this->getPageWidth() - $watermarkW) / 2,
            ($this->getPageHeight() - $watermarkH) / 2, $watermarkW, $watermarkH, $this->clinicLogoType);
        $this->SetAlpha(1.0);

        if ($this->continuation) {
            $this->drawClinicLogo(4, 38, 9);
        }
    }

    public function drawClinicLogo(float $y, float $maxWidth, float $maxHeight): float {
        [$width, $height] = $this->clinicLogoDimensions;
        $scale = min($maxWidth / $width, $maxHeight / $height);
        $logoW = $width * $scale;
        $logoH = $height * $scale;
        $this->Image('@' . $this->clinicLogo, ($this->getPageWidth() - $logoW) / 2,
            $y, $logoW, $logoH, $this->clinicLogoType);
        return $logoH;
    }
}

$pdf = new ControlledPrescriptionPdf('P', 'mm', 'A4', true, 'UTF-8', false);
$pdf->SetCreator('NeuroExames');
$pdf->SetAuthor(DOCTOR_NAME);
$pdf->SetTitle('Receita de Controle Especial - ' . $r['patient_name']);
$pdf->setPrintHeader(true);
$pdf->setPrintFooter(false);
$leftMargin  = 18;
$rightMargin = 18;
$topMargin   = 16;
$footerTop   = 200;
$pdf->SetMargins($leftMargin, $topMargin, $rightMargin);
$pageWidth = $pdf->getPageWidth();
$contentW  = $pageWidth - $leftMargin - $rightMargin;
$bodyBottom = $footerTop - 6;
$pdf->SetAutoPageBreak(true, $pdf->getPageHeight() - $bodyBottom);

$clinicName = trim((string) ($r['clinic_name'] ?? ''));
$pdf->watermarkOpacity = clinicWatermarkOpacity($clinicName, 0.06);
$clinicLogoData = getOrderClinicLogoDataUri($pdo, $clinicName);
if ($clinicLogoData) {
    $imageBytes = base64_decode(substr($clinicLogoData, strpos($clinicLogoData, ',') + 1), true);
    $dimensions = $imageBytes !== false ? @getimagesizefromstring($imageBytes) : false;
    if ($dimensions !== false && $dimensions[0] > 0 && $dimensions[1] > 0) {
        $pdf->clinicLogo = $imageBytes;
        $pdf->clinicLogoDimensions = $dimensions;
        $pdf->clinicLogoType = match ($dimensions[2]) {
            IMAGETYPE_PNG => 'PNG',
            IMAGETYPE_JPEG => 'JPEG',
            default => '',
        };
    }
}

// Dibuja una caja con borde + título chico en gris + contenido.
function drawBoxField(TCPDF $pdf, float $innerX, float &$curY, float $innerW, string $label, ?string $value, float $labelSize = 6.3, float $valueSize = 9.5, bool $compact = false): void {
    if ($value === null || trim($value) === '') { return; }
    $label = mb_strtoupper($label, 'UTF-8');
    $pdf->SetFont('freesans', '', $labelSize);
    if ($compact) {
        $labelHeight = $pdf->getStringHeight($innerW, $label);
        $pdf->SetFont('freesans', 'B', $valueSize);
        $firstLineHeight = $pdf->getStringHeight($innerW, 'M');
        if ($curY + $labelHeight + 0.3 + $firstLineHeight > $pdf->getPageHeight() - $pdf->getBreakMargin()) {
            $pdf->AddPage();
            $curY = $pdf->GetY();
        }
        $pdf->SetFont('freesans', '', $labelSize);
    }
    $pdf->SetTextColor(79, 90, 104);
    $pdf->MultiCell($innerW, 0, $label, 0, 'L', false, 1, $innerX, $curY);
    $curY = $pdf->GetY() + 0.3;
    $pdf->SetFont('freesans', 'B', $valueSize);
    $pdf->SetTextColor(20, 26, 34);
    $pdf->MultiCell($innerW, 0, mb_strtoupper($value, 'UTF-8'), 0, 'L', false, 1, $innerX, $curY);
    $curY = $pdf->GetY() + ($compact ? 1.4 : 2.8);
}

// Dibuja el fondo + título del encabezado de un recuadro.
function drawBoxHeader(TCPDF $pdf, float $x, float $y, float $w, float $h, string $title, array $bg): void {
    $pdf->SetFillColorArray($bg);
    $pdf->Rect($x, $y, $w, $h, 'F');
    $pdf->SetFont('freesans', 'B', 8);
    $pdf->SetTextColor(79, 90, 104);
    $pdf->MultiCell($w, 0, mb_strtoupper($title, 'UTF-8'), 0, 'C', false, 1, $x, $y + ($h - 3.2) / 2);
}

for ($via = 1; $via <= $vias; $via++) {
    $pdf->continuation = false;
    $pdf->AddPage();
    $pdf->continuation = true;
    $rowTopY = $pdf->GetY();

if ($clinicName !== '') {
    $logoH = $pdf->clinicLogoDimensions !== null ? $pdf->drawClinicLogo($rowTopY, 55, 20) : 0;
    if ($logoH === 0) {
        $pdf->SetFont('freesans', 'B', 12.5);
        $pdf->SetTextColor(...$INK);
        $pdf->MultiCell($contentW, 0, mb_strtoupper($clinicName, 'UTF-8'), 0, 'C', false, 1, $leftMargin, $rowTopY);
        $logoH = $pdf->GetY() - $rowTopY;
    }
    $curY = $rowTopY + max(16, $logoH + 1.5);
    if (!empty($r['clinic_address'])) {
        $pdf->SetFont('freesans', '', 8.5);
        $pdf->SetTextColor(...$SECONDARY);
        $pdf->MultiCell($contentW, 0, mb_strtoupper($r['clinic_address'], 'UTF-8'), 0, 'C', false, 1, $leftMargin, $curY);
        $curY = $pdf->GetY();
    }
    $headerBottom = $curY + 3;
} else {
    $logoW0 = 16.4;
    $logoH0 = 14.8;
    $textX  = $leftMargin + $logoW0 + 3.7;
    $rightW = 45;
    $leftW  = $contentW - $rightW - ($logoW0 + 3.7);

    $logoPath = realpath(__DIR__ . '/../../assets/cerebro.svg');
    if ($logoPath && file_exists($logoPath)) {
        // @ antes de ImageSVG: alguns renders de SVG podem emitir avisos em TCPDF.
        @$pdf->ImageSVG($logoPath, $leftMargin, $rowTopY, $logoW0, $logoH0, '', '', '', 0, false);
    }

    $pdf->SetFont('freesans', 'B', 12.5);
    $pdf->SetTextColor(...$INK);
    $pdf->MultiCell($leftW, 0, DOCTOR_NAME, 0, 'L', false, 1, $textX, $rowTopY);
    $pdf->SetFont('freesans', '', 8.5);
    $pdf->SetTextColor(...$SECONDARY);
    $pdf->MultiCell($leftW, 0, 'Neurologia · Psiquiatria · Neuropediatria · Psiquiatria da Infância e Adolescência', 0, 'L', false, 1, $textX, $pdf->GetY() + 0.8);
    $leftBottom = max($pdf->GetY(), $rowTopY + $logoH0);
    $pdf->SetFont('freesans', 'B', 8.5);
    $pdf->SetTextColor(...$INK);
    $pdf->MultiCell($rightW, 0, DOCTOR_CRM, 0, 'R', false, 1, $leftMargin + $contentW - $rightW, $rowTopY);
    $pdf->SetFont('freesans', '', 8.5);
    $pdf->SetTextColor(...$SECONDARY);
    $pdf->MultiCell($rightW, 0, 'CNPJ 23.420.313/0001-02', 0, 'R', false, 1, $leftMargin + $contentW - $rightW, $pdf->GetY() + 0.5);
    $headerBottom = max($leftBottom, $pdf->GetY()) + 3;
}

$pdf->SetDrawColor(...$ACCENT);
$pdf->SetLineWidth(0.5);
$pdf->Line($leftMargin, $headerBottom, $leftMargin + $contentW, $headerBottom);
$pdf->SetY($headerBottom + 6);

// ── Título + Nº ──────────────────────────────────────────────────────────
$titleTopY = $pdf->GetY();
$pdf->SetFont('freesans', 'B', 8.5);
$pdf->SetTextColor(...$ACCENT);
$pdf->MultiCell($contentW - 60, 0, 'RECEITA DE CONTROLE ESPECIAL', 0, 'L', false, 1, $leftMargin, $titleTopY);
$pdf->SetFont('freesans', 'B', 16);
$pdf->SetTextColor(...$INK);
$pdf->MultiCell($contentW - 60, 0, 'ELETRÔNICA', 0, 'L', false, 1, $leftMargin, $pdf->GetY() + 1.2);
$titleBottomY = $pdf->GetY();

$numBoxW = 54;
$numBoxX = $leftMargin + $contentW - $numBoxW;
$pdf->SetFont('freesans', '', 8.5);
$pdf->SetTextColor(...$SECONDARY);
$pdf->MultiCell($numBoxW, 0, 'Nº', 0, 'R', false, 1, $numBoxX, $titleTopY);
$pdf->SetFont('freesans', 'B', 11);
$pdf->SetTextColor(...$INK);
$pdf->MultiCell($numBoxW, 0, (string)($r['anvisa_numero'] ?: $r['id']), 0, 'R', false, 1, $numBoxX, $pdf->GetY() + 0.8);

$pdf->SetY(max($titleBottomY, $pdf->GetY()) + 6);

// ── Fila 2: EMITENTE + PACIENTE ──────────────────────────────────────────
$gapCol  = 8;
$colW    = ($contentW - $gapCol) / 2;
$emitX   = $leftMargin;
$patX    = $leftMargin + $colW + $gapCol;
$boxTopY = $pdf->GetY();
$pad     = 5;
$headerH = 6.5;

$emitCurY = $boxTopY + $headerH + $pad;
$pdf->SetFont('freesans', 'B', 10.5);
$pdf->SetTextColor(...$INK);
$pdf->MultiCell($colW - 2 * $pad, 0, DOCTOR_NAME, 0, 'L', false, 1, $emitX + $pad, $emitCurY);
$emitCurY = $pdf->GetY() + 2.6;
drawBoxField($pdf, $emitX + $pad, $emitCurY, $colW - 2 * $pad, 'CPF/Passaporte', DOCTOR_CPF);
drawBoxField($pdf, $emitX + $pad, $emitCurY, $colW - 2 * $pad, 'CRM', preg_replace('/^CRM\s*/i', '', DOCTOR_CRM));
drawBoxField($pdf, $emitX + $pad, $emitCurY, $colW - 2 * $pad, 'Endereço', DOCTOR_ADDRESS);
$emitBottomY = $emitCurY;

$patCurY = $boxTopY + $headerH + $pad;
$pdf->SetFont('freesans', 'B', 10.5);
$pdf->SetTextColor(...$INK);
$pdf->MultiCell($colW - 2 * $pad, 0, mb_strtoupper($r['patient_name'], 'UTF-8'), 0, 'L', false, 1, $patX + $pad, $patCurY);
$patCurY = $pdf->GetY() + 2.6;
drawBoxField($pdf, $patX + $pad, $patCurY, $colW - 2 * $pad, 'CPF/Passaporte', $r['patient_identity_card']);
drawBoxField($pdf, $patX + $pad, $patCurY, $colW - 2 * $pad, 'Endereço', $r['patient_address']);
$patBottomY = $patCurY;

$boxBottomY = max($emitBottomY, $patBottomY) + $pad - 2.6;

drawBoxHeader($pdf, $emitX, $boxTopY, $colW, $headerH, 'Emitente', $HEADER_BG);
drawBoxHeader($pdf, $patX, $boxTopY, $colW, $headerH, 'Paciente', $HEADER_BG);
$pdf->SetDrawColorArray($BORDER);
$pdf->SetLineWidth(0.3);
$pdf->Rect($emitX, $boxTopY, $colW, $boxBottomY - $boxTopY, 'D');
$pdf->Rect($patX, $boxTopY, $colW, $boxBottomY - $boxTopY, 'D');
$pdf->SetDrawColorArray($ACCENT);
$pdf->SetLineWidth(0.4);
$pdf->Line($emitX, $boxTopY + $headerH, $emitX + $colW, $boxTopY + $headerH);
$pdf->Line($patX, $boxTopY + $headerH, $patX + $colW, $boxTopY + $headerH);

$pdf->SetY($boxBottomY + 6);

// ── Fila 3: PRESCRIÇÃO ───────────────────────────────────────────────────
$rxPad = 3.5;
if ($pdf->GetY() + $headerH + $rxPad + 10 > $bodyBottom) {
    $pdf->AddPage();
}
$rxStartPage = $pdf->getPage();
$rxTopY = $pdf->GetY();
$rxCurY = $rxTopY + $headerH + $rxPad;
drawBoxField($pdf, $leftMargin + $pad, $rxCurY, $contentW - 2 * $pad, 'Nome do medicamento ou substância', ($r['medication_name'] ?? null) ?: '—', 6.3, 10.5, true);
drawBoxField($pdf, $leftMargin + $pad, $rxCurY, $contentW - 2 * $pad, 'Concentração', ($r['medication_concentration'] ?? null), compact: true);
drawBoxField($pdf, $leftMargin + $pad, $rxCurY, $contentW - 2 * $pad, 'Forma farmacêutica', ($r['medication_form'] ?? null), compact: true);
drawBoxField($pdf, $leftMargin + $pad, $rxCurY, $contentW - 2 * $pad, 'Quantidade', ($r['medication_quantity'] ?? null), compact: true);
drawBoxField($pdf, $leftMargin + $pad, $rxCurY, $contentW - 2 * $pad, 'Posologia', ($r['medication_posology'] ?? null), compact: true);
$rxEndPage = $pdf->getPage();
$rxBottomY = min($rxCurY + $rxPad - 1.4, $footerTop - 2);

for ($page = $rxStartPage; $page <= $rxEndPage; $page++) {
    $pdf->setPage($page);
    $boxY = $page === $rxStartPage ? $rxTopY : $topMargin - 1;
    $boxEndY = $page === $rxEndPage ? $rxBottomY : $bodyBottom;
    if ($page === $rxStartPage) {
        drawBoxHeader($pdf, $leftMargin, $boxY, $contentW, $headerH, 'Prescrição', $HEADER_BG);
    }
    $pdf->SetDrawColorArray($BORDER);
    $pdf->SetLineWidth(0.3);
    $pdf->Rect($leftMargin, $boxY, $contentW, $boxEndY - $boxY, 'D');
    if ($page === $rxStartPage) {
        $pdf->SetDrawColorArray($ACCENT);
        $pdf->SetLineWidth(0.4);
        $pdf->Line($leftMargin, $boxY + $headerH, $leftMargin + $contentW, $boxY + $headerH);
    }
}
}

$sig = resolveSigner(DOCTOR_NAME);
$pageCount = $pdf->getNumPages();
for ($page = 1; $page <= $pageCount; $page++) {
    $pdf->setPage($page);
    $pdf->SetAutoPageBreak(false);
    $qrW = 50;
    $qrBottom = drawQrVerificationBox($pdf, $pageWidth - $rightMargin - $qrW, $footerTop,
        $qrW, $r['qr_content'], $r['token'], $r['access_code'] ?? null);
    $pdf->SetY($qrBottom + 4);
    drawSignatureFooter($pdf, $sig['name'], $sig['document'], $sig['documentLabel']);
}

signPdfOutput($pdf, 'receita_especial_' . $recetaId . '_assinada.pdf', $sig, 'recetas_especiais', $recetaId);
