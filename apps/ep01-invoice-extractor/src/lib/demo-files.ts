export interface DemoInvoiceAsset {
  fileName: string;
  url: string;
  mimeType: "application/pdf" | "image/png";
  label: string;
}

export const DEMO_INVOICE_ASSETS: DemoInvoiceAsset[] = [
  {
    fileName: "01-cloudscale-invoice.pdf",
    url: "/demo-invoices/01-cloudscale-invoice.pdf",
    mimeType: "application/pdf",
    label: "CloudScale Web Services LLC (PDF)",
  },
  {
    fileName: "02-metro-office-supply-receipt.png",
    url: "/demo-invoices/02-metro-office-supply-receipt.png",
    mimeType: "image/png",
    label: "Metro Office Supply Co. Receipt (PNG)",
  },
  {
    fileName: "03-harbor-catering-invoice.png",
    url: "/demo-invoices/03-harbor-catering-invoice.png",
    mimeType: "image/png",
    label: "Harbor Bistro & Catering LLC (PNG)",
  },
];
