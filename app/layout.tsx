import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RecipeVault | Your personal cookbook",
  description: "Save the recipes you find online and keep the good ones close.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
