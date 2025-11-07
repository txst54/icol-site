"use client";

export default function Footer() {
  return (
    <footer className="w-full border-t border-gray-300 bg-white text-gray-400 py-6">
      <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-3">
        <p className="text-sm">
          © {new Date().getFullYear()} International Collegiate Origami League. All rights reserved.
        </p>
        <div className="flex gap-5 text-sm">
          <a
            href="/privacy"
            className="hover:text-black transition-colors duration-200"
          >
            Privacy Policy
          </a>
          <a
            href="/terms"
            className="hover:text-black transition-colors duration-200"
          >
            Terms of Service
          </a>
          <a
            href="mailto:contact@yourcompany.com"
            className="hover:text-black transition-colors duration-200"
          >
            Contact
          </a>
        </div>
      </div>
    </footer>
  );
}
