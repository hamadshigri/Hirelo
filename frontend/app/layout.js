import "./globals.css";
import { Providers } from "./providers";

export const metadata = {
  title: "Hirelo | Find your next opportunity",
  description: "Discover opportunities around your skills, experience, and career goals.",
  icons: {
    icon: "/favicon.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
