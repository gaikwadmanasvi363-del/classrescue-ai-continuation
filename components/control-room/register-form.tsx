
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function RegisterForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const supabase = createClient();

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo:
          process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ??
          `${window.location.origin}/auth/callback`,
      },
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Registration successful! Check your email to verify your account.");
  }

  return (
    <form onSubmit={handleRegister} className="flex flex-col gap-5">

      <div>
        <label className="mb-2 block text-sm font-semibold">
          Full Name
        </label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter your full name"
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-cyan-500"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold">
          Email Address
        </label>
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your email"
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-cyan-500"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold">
          Password
        </label>
        <input
          required
          minLength={8}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimum 8 characters"
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-cyan-500"
        />
      </div>

      <button
        disabled={loading}
        className="rounded-xl bg-cyan-600 p-3 font-bold text-white transition hover:bg-cyan-700 disabled:opacity-50"
      >
        {loading ? "Creating account..." : "Create Account"}
      </button>

      {message && (
        <p className="text-sm text-center text-cyan-700">
          {message}
        </p>
      )}

      <p className="text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-cyan-700">
          Login
        </Link>
      </p>
    </form>
  );
}
