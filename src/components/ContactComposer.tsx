import { useEffect, useRef, useState } from "react";
import {
  Briefcase,
  Copy,
  FileCheck2,
  Handshake,
  Mail,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTACT_TOPICS,
  contactDraftText,
  contactEmailHref,
  validateContactDraft,
  verifiedContactEmail,
  type ContactDraft,
  type ContactErrors,
  CONTACT_DELIVERY_MESSAGES,
  type ContactDeliveryReply,
} from "@/lib/contact";
import { contactDeliveryAvailable, sendContactDraft } from "@/lib/contact-delivery-http";

const icons = {
  general: MessageSquare,
  listing: Briefcase,
  partnership: Handshake,
  correction: FileCheck2,
};
const emptyDraft: ContactDraft = {
  topic: "general",
  name: "",
  email: "",
  subject: "",
  message: "",
};

export function ContactComposer() {
  const [draft, setDraft] = useState(emptyDraft);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [feedback, setFeedback] = useState("");
  const [copying, setCopying] = useState<"email" | "message" | null>(null);
  const [copyableDraft, setCopyableDraft] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const copyLock = useRef(false);
  const revision = useRef(0);
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [sending, setSending] = useState(false);
  const [deliveryReply, setDeliveryReply] = useState<ContactDeliveryReply | null>(null);
  const sendLock = useRef(false);
  const requestId = useRef<string | null>(null);
  const website = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const email = verifiedContactEmail();
  const emailHref = contactEmailHref();
  const topic = CONTACT_TOPICS.find((item) => item.id === draft.topic) ?? CONTACT_TOPICS[0];

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void contactDeliveryAvailable(controller.signal).then((available) => {
      if (!controller.signal.aborted) setDeliveryAvailable(available);
    });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, []);

  function edit<K extends keyof ContactDraft>(key: K, value: ContactDraft[K]) {
    if (sendLock.current) return;
    revision.current++;
    setDraft((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setCopyableDraft("");
    setFeedback("");
    if (deliveryReply?.outcome !== "uncertain") {
      requestId.current = null;
      setDeliveryReply(null);
    }
  }

  function validate(): boolean {
    const nextErrors = validateContactDraft(draft);
    setErrors(nextErrors);
    const first = Object.keys(nextErrors)[0];
    if (first) {
      formRef.current
        ?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${first}"]`)
        ?.focus();
      return false;
    }
    return true;
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (
      !deliveryAvailable ||
      sendLock.current ||
      deliveryReply?.outcome === "received" ||
      deliveryReply?.outcome === "uncertain" ||
      !validate()
    )
      return;
    sendLock.current = true;
    setSending(true);
    setDeliveryReply(null);
    setFeedback("");
    try {
      requestId.current ??= crypto.randomUUID();
      const result = await sendContactDraft(draft, website.current?.value ?? "", requestId.current);
      if (!mounted.current) return;
      setDeliveryReply(result);
      if (result.outcome === "received") {
        revision.current++;
        setDraft(emptyDraft);
        setErrors({});
        setCopyableDraft("");
      }
    } catch {
      if (mounted.current)
        setDeliveryReply({ outcome: "uncertain", message: CONTACT_DELIVERY_MESSAGES.uncertain });
    } finally {
      sendLock.current = false;
      if (mounted.current) setSending(false);
    }
  }

  async function copy(kind: "email" | "message") {
    if (copyLock.current || (kind === "email" && !email)) return;
    let text = email ?? "";
    if (kind === "message") {
      const nextErrors = validateContactDraft(draft);
      setErrors(nextErrors);
      if (Object.values(nextErrors).some(Boolean)) {
        setFeedback("");
        const first = Object.keys(nextErrors)[0];
        formRef.current
          ?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${first}"]`)
          ?.focus();
        return;
      }
      text = contactDraftText(draft);
      setCopyableDraft(text);
    }
    copyLock.current = true;
    const currentRevision = revision.current;
    setCopying(kind);
    setFeedback("");
    try {
      await navigator.clipboard.writeText(text);
      if (currentRevision === revision.current)
        setFeedback(
          kind === "email"
            ? "Email address copied. Nothing has been sent."
            : "Message copied. Nothing has been sent.",
        );
    } catch {
      if (currentRevision === revision.current)
        setFeedback(
          kind === "email"
            ? "Copy is unavailable. Select and copy the address instead."
            : "Copy is unavailable. Select and copy the draft below. Nothing has been sent.",
        );
    } finally {
      copyLock.current = false;
      setCopying(null);
    }
  }

  function reset() {
    if (sendLock.current) return;
    revision.current++;
    setDraft(emptyDraft);
    setErrors({});
    setFeedback("");
    setCopyableDraft("");
    requestId.current = null;
    setDeliveryReply(null);
    if (website.current) website.current.value = "";
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      <section aria-labelledby="enquiry-types-title">
        <h2 id="enquiry-types-title" className="text-2xl font-semibold tracking-tight">
          How can we help?
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Choose an enquiry type to see what to include in your message.
        </p>
        <fieldset className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <legend className="sr-only">Enquiry type</legend>
          {CONTACT_TOPICS.map((item) => {
            const Icon = icons[item.id];
            return (
              <label
                key={item.id}
                className={
                  "group cursor-pointer rounded-2xl border p-5 transition-colors " +
                  (draft.topic === item.id
                    ? "border-primary/50 bg-secondary"
                    : "border-border bg-card hover:border-primary/40")
                }
              >
                <span className="mb-5 flex items-center justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-primary/10 bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <input
                    type="radio"
                    name="enquiry-type"
                    value={item.id}
                    checked={draft.topic === item.id}
                    onChange={() => edit("topic", item.id)}
                    className="h-4 w-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                  />
                </span>
                <span className="block text-base font-semibold leading-6 text-foreground">
                  {item.title}
                </span>
                <span className="mt-2 block text-sm leading-6 text-muted-foreground">
                  {item.description}
                </span>
              </label>
            );
          })}
        </fieldset>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)] lg:gap-8">
        <section
          aria-labelledby="contact-draft-title"
          className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="contact-draft-title" className="text-2xl font-semibold tracking-tight">
              {deliveryAvailable ? "Send your enquiry" : "Prepare your enquiry"}
            </h2>
            <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
              {deliveryAvailable ? "Secure contact form" : "Direct sending setup pending"}
            </span>
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {deliveryAvailable
              ? "Send directly from this page. Formspree processes your enquiry and sends a notification to our approved Gmail inbox."
              : "Direct sending is being connected. You can prepare and copy a draft or use the email address shown."}
          </p>
          <p className="mt-5 rounded-xl border border-primary/15 bg-secondary/60 p-4 text-sm leading-6 text-foreground">
            {topic.prompt}
          </p>
          <form
            ref={formRef}
            noValidate
            onSubmit={send}
            onReset={reset}
            className="mt-6 space-y-5"
            aria-label="Contact enquiry"
          >
            <div hidden aria-hidden="true">
              <label htmlFor="cf-website">Leave this field empty</label>
              <input
                id="cf-website"
                name="website"
                ref={website}
                type="text"
                tabIndex={-1}
                autoComplete="off"
              />
            </div>
            {Object.values(errors).some(Boolean) && (
              <p role="alert" className="text-sm font-medium text-destructive">
                Review the highlighted fields. Nothing has been sent.
              </p>
            )}
            <fieldset disabled={sending} className="space-y-5">
              <legend className="sr-only">Enquiry details</legend>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="cf-name">
                    Your name <span className="text-muted-foreground">(required)</span>
                  </Label>
                  <Input
                    id="cf-name"
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={100}
                    value={draft.name}
                    onChange={(event) => edit("name", event.target.value)}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? "cf-name-error" : undefined}
                  />
                  {errors.name && (
                    <p id="cf-name-error" className="text-xs text-destructive">
                      {errors.name}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cf-email">
                    Your email <span className="text-muted-foreground">(required)</span>
                  </Label>
                  <Input
                    id="cf-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={draft.email}
                    onChange={(event) => edit("email", event.target.value)}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "cf-email-error" : undefined}
                  />
                  {errors.email && (
                    <p id="cf-email-error" className="text-xs text-destructive">
                      {errors.email}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cf-subject">
                  Subject <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="cf-subject"
                  name="subject"
                  maxLength={150}
                  value={draft.subject}
                  placeholder={topic.title}
                  onChange={(event) => edit("subject", event.target.value)}
                  aria-invalid={!!errors.subject}
                  aria-describedby={errors.subject ? "cf-subject-error" : undefined}
                />
                {errors.subject && (
                  <p id="cf-subject-error" className="text-xs text-destructive">
                    {errors.subject}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="cf-message">
                  Message <span className="text-muted-foreground">(required)</span>
                </Label>
                <Textarea
                  id="cf-message"
                  name="message"
                  required
                  rows={6}
                  maxLength={2000}
                  value={draft.message}
                  onChange={(event) => edit("message", event.target.value)}
                  aria-invalid={!!errors.message}
                  aria-describedby={
                    errors.message ? "cf-message-help cf-message-error" : "cf-message-help"
                  }
                />
                <div
                  id="cf-message-help"
                  className="flex flex-wrap justify-between gap-2 text-xs leading-5 text-muted-foreground"
                >
                  <span>Do not include resumes, passwords, OTPs or payment details.</span>
                  <span>{draft.message.length.toLocaleString("en-IN")} / 2,000</span>
                </div>
                {errors.message && (
                  <p id="cf-message-error" className="text-xs text-destructive">
                    {errors.message}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-3 border-t border-border pt-5">
                <Button
                  type="submit"
                  className="min-h-11"
                  disabled={
                    !deliveryAvailable ||
                    sending ||
                    deliveryReply?.outcome === "received" ||
                    deliveryReply?.outcome === "uncertain"
                  }
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {sending ? "Sending…" : "Send Message"}
                </Button>
                <Button
                  type="button"
                  className="min-h-11"
                  variant="outline"
                  disabled={copying !== null}
                  onClick={() => void copy("message")}
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  {copying === "message" ? "Copying…" : "Copy message"}
                </Button>
                <Button type="reset" variant="outline" className="min-h-11">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Clear draft
                </Button>
              </div>
            </fieldset>
            {deliveryReply && (
              <p
                role={deliveryReply.outcome === "received" ? "status" : "alert"}
                aria-live="polite"
                className="rounded-xl border border-border bg-muted/40 p-4 text-sm leading-6"
              >
                {deliveryReply.message}
              </p>
            )}
            <p className="text-xs leading-6 text-muted-foreground">
              Drafts stay in page memory until you send or copy them. Sending shares your name,
              email and message with Formspree and the Career Alerts inbox. Clear draft does not
              erase submitted enquiries, your clipboard or browser-managed autofill. Do not include
              personal documents or sensitive information.
            </p>
          </form>
          {copyableDraft && (
            <div className="mt-5 space-y-2">
              <Label htmlFor="copyable-contact-draft">Copyable draft</Label>
              <Textarea
                id="copyable-contact-draft"
                readOnly
                rows={7}
                value={copyableDraft}
                onFocus={(event) => event.target.select()}
              />
            </div>
          )}
          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="mt-4 text-sm leading-6 text-muted-foreground"
          >
            {feedback}
          </p>
        </section>

        <aside aria-label="Contact availability and privacy" className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-border bg-card p-6 sm:p-7">
            <span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Mail className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="text-xl font-semibold tracking-tight">Email Career Alerts</h2>
            {email ? (
              <p className="mt-3 select-all break-all text-sm font-semibold text-primary">
                {email}
              </p>
            ) : (
              <p className="mt-3 text-sm font-medium text-foreground">
                Business email verification pending
              </p>
            )}
            <p id="email-availability" className="mt-3 text-sm leading-6 text-muted-foreground">
              {email
                ? "Copy the address into your preferred email service. Sending an email happens outside this website."
                : "Email links and message delivery are disabled until an active business email address is configured and verified. No unverified contact address is displayed here."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={!email || copying !== null}
                aria-describedby="email-availability"
                onClick={() => void copy("email")}
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {copying === "email" ? "Copying…" : "Copy Email"}
              </Button>
              {emailHref ? (
                <Button asChild variant="outline" className="min-h-11">
                  <a href={emailHref}>Open Email App</a>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled
                  aria-describedby="email-availability"
                >
                  Open Email App
                </Button>
              )}
            </div>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Opening an email app does not confirm that a message was sent or delivered.
            </p>
          </section>
          <section className="rounded-2xl border border-primary/15 bg-secondary/60 p-6 sm:p-7">
            <ShieldCheck className="mb-4 h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold">Keep your details safe</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              A short explanation and relevant public links are enough. Please avoid personal
              documents, confidential employer information and account credentials.
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Job listing requests are subject to editorial checks. Contacting Career Alerts does
              not guarantee publication, a partnership or employment.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
