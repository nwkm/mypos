import { convertFileSrc } from "@tauri-apps/api/core";

export interface PdfLogo {
  dataUrl: string;
  format: "PNG" | "JPEG" | "WEBP";
  width: number;
  height: number;
}

const MAX_HEIGHT_MM = 14;
const MAX_WIDTH_MM = 30;

function formatFor(logoPath: string): PdfLogo["format"] {
  const ext = logoPath.split(".").pop()?.toLowerCase();
  if (ext === "png") return "PNG";
  if (ext === "webp") return "WEBP";
  return "JPEG";
}

/** Fetches a store logo (stored as a local file path) and prepares it for
 * jsPDF's `addImage`, which needs in-memory image data plus dimensions
 * scaled (preserving aspect ratio) to fit within the invoice header band. */
export async function loadStoreLogoForPdf(logoPath: string): Promise<PdfLogo | null> {
  try {
    const res = await fetch(convertFileSrc(logoPath));
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const { width, height } = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error("failed to load logo image"));
      img.src = dataUrl;
    });
    const scale = Math.min(MAX_HEIGHT_MM / height, MAX_WIDTH_MM / width, 1);
    return { dataUrl, format: formatFor(logoPath), width: width * scale, height: height * scale };
  } catch {
    return null;
  }
}
