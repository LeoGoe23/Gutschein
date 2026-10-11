import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ThemeRegistry from './ThemeRegistry';
import ContactRequestProvider from './components/ContactRequestProvider';
import Header from './components/Header';
import Footer from './components/Footer';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL('https://gutscheinery.de'),
  title: {
    default: "Gutscheinery - Digitale Gutscheine für Ihr Unternehmen",
    template: "%s | Gutscheinery",
  },
  description: "Digitale Gutscheinlösungen für lokale Unternehmen.",
  openGraph: {
    type: 'website',
    locale: 'de_DE',
    siteName: 'Gutscheinery',
    title: 'Gutscheinery - Digitale Gutscheine für Ihr Unternehmen',
    description: 'Digitale Gutscheinlösungen für lokale Unternehmen.',
    images: [{ url: '/logo.png', alt: 'Gutscheinery' }],
  },
  twitter: { card: 'summary', images: ['/logo.png'] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="de"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeRegistry>
          <ContactRequestProvider>
            <Header />
            {children}
            <Footer />
          </ContactRequestProvider>
        </ThemeRegistry>
      </body>
    </html>
  );
}
