"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/app/lib/supabaseClient";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    async function checkAuth() {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        router.push("/orders");
      } else {
        router.push("/login");
      }
    }
    checkAuth();
  }, [router]);

  return (
    <main style={{ maxWidth: 600, margin: "40px auto", padding: 16, textAlign: "center" }}>
      <h1 style={{ fontSize: 28, fontWeight: 800 }}>Készlet & Rendelés Kezelő</h1>
      <p style={{ marginTop: 16, opacity: 0.8 }}>Átirányítás...</p>
    </main>
  );
}
