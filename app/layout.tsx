import "./globals.css";
export const metadata = { title: "AsoFit — see yourself in the cloth, in 3D", description: "Upload front, left, back and right photos, pick a Nigerian cloth style, and turn your 3D self around before the tailor cuts." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
