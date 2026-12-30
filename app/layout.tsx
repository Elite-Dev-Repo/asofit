import "./globals.css";
import { PRODUCT_NAME } from "@/lib/config";
export const metadata = {
  title: `${PRODUCT_NAME} — hanger shot in, listing pack out`,
  description: "For one-of-one thrift and resale sellers: turn a hanger or floor photo into a trusted listing pack with on-body preview, real photos, measurements and caption.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
