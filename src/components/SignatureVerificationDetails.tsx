interface SignatureVerificationDetailsProps {
  signing: boolean;
  code?: string;
  accessCode?: string;
  textColor: string;
  secondaryColor: string;
}

export function SignatureVerificationDetails({
  signing, code, accessCode, textColor, secondaryColor,
}: SignatureVerificationDetailsProps) {
  if (signing) {
    // TCPDF fills this space directly in the imported PDF before signing it.
    return <div data-signature-panel="" style={{ flex: 1, minWidth: 0, minHeight: '22mm' }} />;
  }

  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: '9.75pt', fontWeight: 600, color: textColor, lineHeight: 1.3 }}>
        Documento assinado digitalmente
      </div>
      <div style={{ height: '1.3mm' }} />
      <div style={{ fontSize: '9pt', color: secondaryColor, lineHeight: 1.5 }}>
        Conforme ICP-Brasil (MP 2.200-2/2001) por Juan Marcelo Cabello Merida Ltda.
        {' '}Verifique a autenticidade e a integridade em <span style={{ fontWeight: 500, color: textColor }}>validar.iti.gov.br</span>.
      </div>
      <div style={{ height: '1.3mm' }} />
      <div style={{ fontSize: '9pt', color: secondaryColor, lineHeight: 1.5 }}>
        Código <span style={{ fontWeight: 500, color: textColor }}>{code || '—'}</span>
        {' · '}Acesso <span style={{ fontWeight: 500, color: textColor }}>{accessCode || '—'}</span>
      </div>
    </div>
  );
}
