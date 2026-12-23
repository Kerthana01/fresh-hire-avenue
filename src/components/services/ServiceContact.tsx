import { useState } from "react";
import { Copy, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_EMAIL } from "@/lib/seo-schema";

export function ServiceContact({ emailHref }: { emailHref?: string }) {
  const [message, setMessage] = useState("");
  const [copying, setCopying] = useState(false);
  async function copyEmail() {
    setCopying(true);
    setMessage("");
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setMessage("Email address copied. Paste it into your email service.");
    } catch {
      setMessage("Copy is unavailable. Select and copy the email address below.");
    } finally {
      setCopying(false);
    }
  }
  return (
    <section aria-label="Contact Career Alerts" className="space-y-3">
      <p className="text-sm font-medium">Prefer to enquire first?</p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="select-all break-all text-sm font-semibold text-primary">
          {CONTACT_EMAIL}
        </span>
        <Button type="button" onClick={copyEmail} disabled={copying} className="min-h-11">
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
          {copying ? "Copying…" : "Copy Email"}
        </Button>
      </div>
      {emailHref && (
        <a
          href={emailHref}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline underline-offset-4"
        >
          <Mail className="h-4 w-4" aria-hidden="true" /> Open Email App
        </a>
      )}
      <p role="status" aria-live="polite" className="text-xs leading-6 text-muted-foreground">
        {message}
      </p>
      <p className="text-xs leading-6 text-muted-foreground">
        An enquiry does not confirm a booking. Email is handled by your email provider; do not send
        resumes, passwords, payment details or other sensitive information.
      </p>
    </section>
  );
}
