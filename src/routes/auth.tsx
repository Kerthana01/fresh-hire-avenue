import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Briefcase } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { safeDashboardReturn, type DashboardPath } from "@/lib/dashboard/model";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { returnTo?: DashboardPath } => {
    const returnTo = safeDashboardReturn(search.returnTo);
    return returnTo ? { returnTo } : {};
  },
  head: () => ({
    meta: [
      { title: "Sign in — Career Alerts" },
      { name: "description", content: "Sign in to Career Alerts." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { returnTo } = Route.useSearch();
  const [email, setEmail] = useState("");
  const signInPassword = useRef<HTMLInputElement>(null);
  const signUpPassword = useRef<HTMLInputElement>(null);
  const passwordRequestPending = useRef(false);
  const [busy, setBusy] = useState(false);

  const clearPasswords = () => {
    if (signInPassword.current) signInPassword.current.value = "";
    if (signUpPassword.current) signUpPassword.current.value = "";
  };

  useEffect(() => {
    if (!loading && user) {
      if (returnTo) window.location.assign(returnTo);
      else navigate({ to: "/" });
    }
  }, [user, loading, navigate, returnTo]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordRequestPending.current) return;
    passwordRequestPending.current = true;
    setBusy(true);
    const input = signInPassword.current;
    try {
      if (!input?.value) {
        toast.error("Enter your password to sign in.");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password: input.value });
      if (error) {
        toast.error("Sign-in failed. Check your details and try again.");
        return;
      }
      toast.success("Welcome back!");
      if (returnTo) window.location.assign(returnTo);
      else navigate({ to: "/" });
    } catch {
      toast.error("Sign-in could not be completed. Please try again.");
    } finally {
      if (input) input.value = "";
      clearPasswords();
      passwordRequestPending.current = false;
      setBusy(false);
    }
  };

  const signUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordRequestPending.current) return;
    passwordRequestPending.current = true;
    setBusy(true);
    const input = signUpPassword.current;
    try {
      if (!input?.value) {
        toast.error("Enter a password to create your account.");
        return;
      }
      const { error } = await supabase.auth.signUp({
        email,
        password: input.value,
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (error) {
        toast.error("Account creation failed. Check your details and try again.");
        return;
      }
      toast.success("Account created — you can sign in now.");
    } catch {
      toast.error("Account creation could not be completed. Please try again.");
    } finally {
      if (input) input.value = "";
      clearPasswords();
      passwordRequestPending.current = false;
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setBusy(false);
      toast.error("Google sign-in failed");
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/" });
  };

  return (
    <div className="container mx-auto flex min-h-[calc(100vh-200px)] max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-[image:var(--gradient-hero)] text-primary-foreground">
          <Briefcase className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold">Welcome to Career Alerts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in to manage jobs and personalize your feed.
        </p>
      </div>
      <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-[var(--shadow-soft)]">
        <Tabs defaultValue="signin">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="signin">Sign in</TabsTrigger>
            <TabsTrigger value="signup">Create account</TabsTrigger>
          </TabsList>
          <TabsContent value="signin" className="mt-4">
            <form onSubmit={signIn} className="space-y-3">
              <Field label="Email" htmlFor="signin-email">
                <Input
                  id="signin-email"
                  name="email"
                  autoComplete="username"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Field label="Password" htmlFor="signin-password">
                <Input
                  ref={signInPassword}
                  id="signin-password"
                  name="password"
                  autoComplete="current-password"
                  type="password"
                  required
                />
              </Field>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="signup" className="mt-4">
            <form onSubmit={signUp} className="space-y-3">
              <Field label="Email" htmlFor="signup-email">
                <Input
                  id="signup-email"
                  name="email"
                  autoComplete="username"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Field label="Password" htmlFor="signup-password">
                <Input
                  ref={signUpPassword}
                  id="signup-password"
                  name="password"
                  autoComplete="new-password"
                  type="password"
                  required
                  minLength={6}
                />
              </Field>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Creating…" : "Create account"}
              </Button>
              <p className="text-xs text-muted-foreground">
                The first account created automatically becomes admin.
              </p>
            </form>
          </TabsContent>
        </Tabs>
        <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> or <div className="h-px flex-1 bg-border" />
        </div>
        <Button variant="outline" className="w-full" onClick={google} disabled={busy}>
          Continue with Google
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-xs">
        {label}
      </Label>
      {children}
    </div>
  );
}
