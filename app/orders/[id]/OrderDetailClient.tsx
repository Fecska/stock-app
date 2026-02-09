"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/app/lib/supabaseClient";
import { Order, Product, OrderItem } from "@/app/types/database";
import { PresenceIndicator } from "@/app/components/PresenceIndicator";

export default function OrderDetailClient({ orderId }: { orderId?: string }) {
  const router = useRouter();
  const params = useParams();

  // ✅ biztos oid: prop -> ha nincs, URL params.id -> string / string[] kezeléssel
  const oid =
    (orderId && String(orderId)) ||
    (typeof (params as any)?.id === "string"
      ? (params as any).id
      : Array.isArray((params as any)?.id)
      ? (params as any).id[0]
      : "");

  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [productId, setProductId] = useState<string>("");
  const [qty, setQty] = useState<number>(1);
  const [saving, setSaving] = useState(false);

  const isConfirmed = useMemo(() => order?.status === "CONFIRMED", [order]);

  async function loadAll() {
    setLoading(true);
    setMsg(null);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.push("/login");
      return;
    }

    if (!oid) {
      setMsg("Hiányzik az order ID (URL params.id / prop).");
      setLoading(false);
      return;
    }

    const oRes = await supabase
      .from("orders")
      .select("*")
      .eq("id", oid)
      .single();

    if (oRes.error) {
      setMsg(oRes.error.message);
      setLoading(false);
      return;
    }
    setOrder(oRes.data as Order);

    const pRes = await supabase
      .from("products")
      .select("id, sku, name, stock_qty")
      .order("name", { ascending: true });

    if (pRes.error) {
      setMsg(pRes.error.message);
      setLoading(false);
      return;
    }
    setProducts((pRes.data ?? []) as Product[]);

    const iRes = await supabase
      .from("order_items")
      .select("id, qty, product_id, products:product_id (sku, name)")
      .eq("order_id", oid)
      .order("created_at", { ascending: true });

    if (iRes.error) {
      setMsg(iRes.error.message);
      setLoading(false);
      return;
    }

    // ✅ TS néha hisztizik, ez stabil
    setItems((iRes.data ?? []) as unknown as OrderItem[]);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();

    if (!oid) return;

    // ✅ REALTIME: Figyeli az order_items táblát
    const itemsChannel = supabase
      .channel(`order-items-${oid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "order_items", filter: `order_id=eq.${oid}` }, (payload) => {
        console.log("🔄 Tétel változás:", payload);
        loadAll();
      })
      .subscribe();

    // ✅ REALTIME: Figyeli az orders táblát
    const ordersChannel = supabase
      .channel(`order-${oid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `id=eq.${oid}` }, (payload) => {
        console.log("🔄 Rendelés változás:", payload);
        loadAll();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(itemsChannel);
      supabase.removeChannel(ordersChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oid]);

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    if (!oid) return setMsg("Hiányzik az orderId.");
    if (isConfirmed) return setMsg("A rendelés már CONFIRMED.");
    if (!productId) return setMsg("Válassz terméket.");
    if (!qty || qty <= 0) return setMsg("Darabszám legyen > 0.");

    setSaving(true);
    const { error } = await supabase.from("order_items").insert([
      { order_id: oid, product_id: productId, qty: Number(qty) },
    ]);
    setSaving(false);

    if (error) return setMsg(error.message);

    setProductId("");
    setQty(1);
    await loadAll();
  }

  async function confirmOrder() {
    setMsg(null);
    if (!oid) return setMsg("Hiányzik az orderId.");

    setSaving(true);

    // 1) Ha van RPC-d:
    const { error } = await supabase.rpc("confirm_order", { p_order_id: oid });

    // 2) Ha NINCS confirm_order, akkor ezt használd helyette:
    // const { error } = await supabase.from("orders").update({ status: "CONFIRMED" }).eq("id", oid);

    setSaving(false);
    if (error) return setMsg(error.message);

    await loadAll();
  }

  async function changeStatus(newStatus: string) {
    setMsg(null);
    if (!oid) return setMsg("Hiányzik az orderId.");

    setSaving(true);
    const { error } = await supabase.from("orders").update({ status: newStatus }).eq("id", oid);
    setSaving(false);

    if (error) return setMsg(error.message);
    // Realtime frissíti automatikusan
  }

  async function deleteItem(itemId: string) {
    if (!confirm("Biztosan törölni szeretnéd ezt a tételt?")) return;

    const { error } = await supabase.from("order_items").delete().eq("id", itemId);
    if (error) setMsg(error.message);
    // Realtime frissíti automatikusan
  }

  function printOrder() {
    window.print();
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

  // Format date helper
  function formatDate(dateStr: string | null): string {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString("hu-HU");
  }

  return (
    <main style={{ maxWidth: 980, margin: "40px auto", padding: 16 }}>
      {/* Presence Indicator */}
      {oid && <PresenceIndicator orderId={oid} />}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>Rendelés {order?.order_no ?? ""}</h1>
          <div style={{ opacity: 0.8, marginTop: 6 }}>
            Vevő: {order?.customer_name ?? "-"} | Státusz: <b>{order?.status ?? "-"}</b>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => router.push("/orders")} style={buttonStyle}>
            Vissza
          </button>

          <button onClick={printOrder} style={buttonStyle}>
            Nyomtatás
          </button>

          {order?.status === "PENDING" && (
            <button onClick={confirmOrder} style={{ ...buttonStyle, background: "#4169e1", color: "white" }} disabled={saving}>
              CONFIRM
            </button>
          )}

          {order?.status === "CONFIRMED" && (
            <button onClick={() => changeStatus("READY_TO_PICKUP")} style={{ ...buttonStyle, background: "#32cd32", color: "white" }} disabled={saving}>
              READY TO PICKUP
            </button>
          )}

          {order?.status !== "CANCELLED" && (
            <button onClick={() => changeStatus("CANCELLED")} style={{ ...buttonStyle, background: "#dc143c", color: "white" }} disabled={saving}>
              CANCEL
            </button>
          )}
        </div>
      </div>

      {msg && <p style={{ color: "crimson", marginTop: 12 }}>{msg}</p>}
      {loading && <p style={{ marginTop: 16 }}>Betöltés...</p>}

      {!loading && order && (
        <>
          {/* Order Details Section */}
          <div
            style={{
              marginTop: 24,
              padding: 20,
              border: "1px solid #eee",
              borderRadius: 12,
              background: "#f8f9fa",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
            }}
          >
            <h2 style={{ gridColumn: "1 / -1", margin: 0, fontSize: 20, fontWeight: 700 }}>
              Rendelés Részletek
            </h2>

            <div>
              <strong>Part No:</strong> {order.part_no || "-"}
            </div>
            <div>
              <strong>NRC Number:</strong> {order.nrc_number || "-"}
            </div>
            <div>
              <strong>Plane Registration:</strong> {order.plane_registration || "-"}
            </div>
            <div>
              <strong>Ordered By:</strong> {order.ordered_by || "-"}
            </div>
            <div>
              <strong>Zone:</strong> {order.zone || "-"}
            </div>
            <div>
              <strong>Alt PN:</strong> {order.alt_pn || "-"}
            </div>
            <div>
              <strong>Stock Deb:</strong> {order.stock_deb || "-"}
            </div>
            <div>
              <strong>Ordered Date:</strong> {formatDate(order.ordered_date)}
            </div>
            <div>
              <strong>ETA:</strong> {formatDate(order.eta)}
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <strong>Note:</strong>
              <div style={{ marginTop: 6, padding: 10, background: "white", borderRadius: 6, minHeight: 40 }}>
                {order.note || "-"}
              </div>
            </div>
          </div>

          <h2 style={{ marginTop: 24 }}>Tételek</h2>

          {!isConfirmed && (
            <form
              onSubmit={addItem}
              style={{
                marginTop: 12,
                padding: 16,
                border: "1px solid #eee",
                borderRadius: 14,
                display: "grid",
                gap: 12,
                maxWidth: 620,
              }}
            >
              <div>
                <label>Termék</label>
                <select value={productId} onChange={(e) => setProductId(e.target.value)} style={inputStyle}>
                  <option value="">— válassz —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} (készlet: {p.stock_qty})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label>Darabszám</label>
                <input type="number" value={qty} onChange={(e) => setQty(Number(e.target.value))} style={inputStyle} />
              </div>

              <button disabled={saving} style={{ ...buttonStyle, padding: 12 }}>
                {saving ? "Mentés..." : "Tétel hozzáadása"}
              </button>
            </form>
          )}

          {items.length === 0 ? (
            <p style={{ marginTop: 12, opacity: 0.8 }}>Még nincs tétel.</p>
          ) : (
            <table style={{ width: "100%", marginTop: 12, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
                  <th style={{ padding: 10 }}>Termék</th>
                  <th style={{ padding: 10 }}>Darab</th>
                  {!isConfirmed && <th style={{ padding: 10 }}>Műveletek</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} style={{ borderBottom: "1px solid #eee" }}>
                    <td style={{ padding: 10 }}>{it.products ? `${it.products.sku} — ${it.products.name}` : it.product_id}</td>
                    <td style={{ padding: 10, fontWeight: 800 }}>{it.qty}</td>
                    {!isConfirmed && (
                      <td style={{ padding: 10 }}>
                        <button onClick={() => deleteItem(it.id)} style={{ ...buttonStyle, padding: "4px 10px", background: "#dc143c", color: "white" }}>
                          Törlés
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {isConfirmed && (
            <div style={{ marginTop: 14, fontSize: 12, opacity: 0.7 }}>
              CONFIRMED után már nem lehet tételeket módosítani.
            </div>
          )}
        </>
      )}
    </main>
  );
}