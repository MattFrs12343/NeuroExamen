<?php
/**
 * Puerto a PHP de normalizeTitleCaseText/normalizeMixedCaseText en
 * src/lib/utils.ts — MISMA regla: solo convierte si el texto está TODO en
 * mayúsculas; si ya tiene minúsculas (mixto), se respeta tal cual. Hace
 * falta un puerto separado (no se puede compartir código JS/PHP) porque los
 * PDFs firmados de Receita de Controle Especial se arman de cero en PHP con
 * TCPDF, leyendo directo de la base — nunca pasan por src/lib/utils.ts.
 */

function normalizeTitleCaseText(?string $text): string {
    if ($text === null) return '';
    $s = trim(preg_replace('/\s+/u', ' ', $text) ?? '');
    if ($s === '') return '';
    $letters = preg_replace('/[^\p{L}]/u', '', $s) ?? '';
    if ($letters !== '' && $letters === mb_strtoupper($letters, 'UTF-8') && $letters !== mb_strtolower($letters, 'UTF-8')) {
        $words = explode(' ', mb_strtolower($s, 'UTF-8'));
        $titled = array_map(function (string $w): string {
            if ($w === '') return $w;
            return mb_strtoupper(mb_substr($w, 0, 1, 'UTF-8'), 'UTF-8') . mb_substr($w, 1, null, 'UTF-8');
        }, $words);
        return implode(' ', $titled);
    }
    return $s;
}

function normalizeMixedCaseText(?string $text): string {
    if ($text === null) return '';
    // Colapsa espacios/tabs seguidos pero preserva los saltos de línea
    // intencionales (ej. Posologia con varias instruções, una por línea) —
    // mismo criterio que normalizeMixedCaseText en src/lib/utils.ts.
    $normalized = str_replace("\r\n", "\n", $text);
    $s = trim(preg_replace('/[ \t]+/u', ' ', $normalized) ?? '');
    if ($s === '') return '';
    $letters = preg_replace('/[^\p{L}]/u', '', $s) ?? '';
    if ($letters !== '' && $letters === mb_strtoupper($letters, 'UTF-8') && $letters !== mb_strtolower($letters, 'UTF-8')) {
        $lower = mb_strtolower($s, 'UTF-8');
        return mb_strtoupper(mb_substr($lower, 0, 1, 'UTF-8'), 'UTF-8') . mb_substr($lower, 1, null, 'UTF-8');
    }
    return $s;
}

/**
 * Quita espacios y signos iniciales de un nombre de paciente.
 * Ejemplo: ':BENEDITO MORENO' -> 'BENEDITO MORENO'.
 */
function cleanPatientName(?string $text): string {
    $s = trim((string) $text);
    if ($s === '') return '';
    $clean = preg_replace('/^[^\p{L}]+/u', '', $s);
    return trim($clean ?? $s);
}
