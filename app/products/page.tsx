"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/app/lib/supabaseClient";

type Product = {
  id: string;
  sku: string;
  name: string;
  stock_qty: number;
  min_qty: number;
  location: string | null;
};

export default function ProductsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  // Új termék form
  const [showForm, setShowForm] = useState(false);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [stockQty, setStockQty] = useState<number>(0);
  const [minQty, setMinQty] = useState<number>(0);
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setMsg(null);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.push("/login");
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .select("id, sku, name, stock_qty, min_qty, location")
      .order("name", { ascending: true });

    if (error) setMsg(error.message);
    setRows((data ?? []) as Product[]);
    setLoading(false);
  }

  useEffect(() => {
    load();

    // ✅ REALTIME: Figyeli a products táblát
    const channel = supabase
      .channel('products-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (payload) => {
        console.log('🔄 Termék változás:', payload);
        load(); // Újra betölti az adatokat
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);

    // alap validáció
    if (!sku.trim() || !name.trim()) {
      setMsg("SKU és Név kötelező.");
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("products").insert([
      {
        sku: sku.trim(),
        name: name.trim(),
        stock_qty: Number(stockQty) || 0,
        min_qty: Number(minQty) || 0,
        location: location.trim() ? location.trim() : null,
      },
    ]);

    setSaving(false);

    if (error) {
      setMsg(error.message);
      return;
    }

    // ürítés + frissítés
    setSku("");
    setName("");
    setStockQty(0);
    setMinQty(0);
    setLocation("");
    setShowForm(false);
    await load();
  }

  async function updateStock(productId: string, newQty: number) {
    const { error } = await supabase
      .from("products")
      .update({ stock_qty: newQty })
      .eq("id", productId);

    if (error) {
      setMsg(error.message);
    }
    // Realtime automatikusan frissíti a listát
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: 10,
    border: "1px solid #ddd",
    borderRadius: 8,
    marginTop: 6,
    outline: "none",
  };

  const buttonStyle: React.CSSProperties = {
    padding: 10,
    border: "1px solid #ddd",
    borderRadius: 10,
    fontWeight: 700,
    cursor: "pointer",
    background: "white",
  };

  return (
    <main style={{ maxWidth: 980, margin: "40px auto", padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800 }}>Készlet</h1>

        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => setShowForm((v) => !v)} style={buttonStyle}>
            {showForm ? "Mégse" : "Új termék"}
          </button>

          <button onClick={logout} style={buttonStyle}>
            Kilépés
          </button>
        </div>
      </div>

      {msg && <p style={{ color: "crimson", marginTop: 12 }}>{msg}</p>}

      {showForm && (
        <form
          onSubmit={addProduct}
          style={{
            marginTop: 16,
            padding: 16,
            border: "1px solid #eee",
            borderRadius: 14,
            display: "grid",
            gap: 12,
            maxWidth: 520,
          }}
        >
          <div>
            <label>SKU (egyedi)</label>
            <input value={sku} onChange={(e) => setSku(e.target.value)} style={inputStyle} />
          </div>

          <div>
            <label>Név</label>
            <input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label>Készlet</label>
              <input
                type="number"
                value={stockQty}
                onChange={(e) => setStockQty(Number(e.target.value))}
                style={inputStyle}
              />
            </div>

            <div>
              <label>Min</label>
              <input
                type="number"
                value={minQty}
                onChange={(e) => setMinQty(Number(e.target.value))}
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label>Hely (opcionális)</label>
            <input value={location} onChange={(e) => setLocation(e.target.value)} style={inputStyle} />
          </div>

          <button disabled={saving} style={{ ...buttonStyle, padding: 12 }}>
            {saving ? "Mentés..." : "Mentés"}
          </button>

          <div style={{ fontSize: 12, opacity: 0.7 }}>
            Tipp: SKU legyen egyedi (pl. ABC-001). Ha duplázod, hibát fog írni.
          </div>
        </form>
      )}

      {loading && <p style={{ marginTop: 16 }}>Betöltés...</p>}

      {!loading && rows.length === 0 && !showForm && (
        <p style={{ marginTop: 16, opacity: 0.8 }}>Nincs még termék a készletben.</p>
      )}

      {!loading && rows.length > 0 && (
        <table style={{ width: "100%", marginTop: 16, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
              <th style={{ padding: 10 }}>SKU</th>
              <th style={{ padding: 10 }}>Név</th>
              <th style={{ padding: 10 }}>Készlet</th>
              <th style={{ padding: 10 }}>Min</th>
              <th style={{ padding: 10 }}>Hely</th>
              <th style={{ padding: 10 }}>Műveletek</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const low = p.stock_qty <= p.min_qty;
              return (
                <tr key={p.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: 10 }}>{p.sku}</td>
                  <td style={{ padding: 10 }}>{p.name}</td>
                  <td style={{ padding: 10, fontWeight: 800 }}>{p.stock_qty}</td>
                  <td style={{ padding: 10 }}>{p.min_qty}</td>
                  <td style={{ padding: 10 }}>
                    {p.location ?? "-"}
                    {low && <span style={{ marginLeft: 10, color: "crimson", fontWeight: 800 }}>ALACSONY</span>}
                  </td>
                  <td style={{ padding: 10 }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        onClick={() => updateStock(p.id, p.stock_qty - 1)}
                        disabled={p.stock_qty <= 0}
                        style={{ ...buttonStyle, padding: "4px 10px", fontSize: 16 }}
                      >
                        −
                      </button>
                      <button
                        onClick={() => updateStock(p.id, p.stock_qty + 1)}
                        style={{ ...buttonStyle, padding: "4px 10px", fontSize: 16 }}
                      >
                        +
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}