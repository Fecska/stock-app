"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/app/lib/supabaseClient";
import { Order } from "@/app/types/database";

type OrderItem = {
  id: string;
  qty: number;
  product_id: string;
  products: { sku: string; name: string } | null;
};

type OrderWithItems = Order & {
  items: OrderItem[];
};

function PrintPageContent() {
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadOrders() {
      const idsParam = searchParams.get("ids");
      if (!idsParam) {
        setLoading(false);
        return;
      }

      const ids = idsParam.split(",");

      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("*")
        .in("id", ids);

      if (ordersError) {
        console.error(ordersError);
        setLoading(false);
        return;
      }

      const ordersWithItems: OrderWithItems[] = [];

      for (const order of ordersData as Order[]) {
        const { data: itemsData } = await supabase
          .from("order_items")
          .select("id, qty, product_id, products:product_id (sku, name)")
          .eq("order_id", order.id);

        ordersWithItems.push({
          ...order,
          items: (itemsData ?? []) as unknown as OrderItem[],
        });
      }

      setOrders(ordersWithItems);
      setLoading(false);

      // Automatikus nyomtatás 1 másodperc után
      setTimeout(() => {
        window.print();
      }, 1000);
    }

    loadOrders();
  }, [searchParams]);

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        <p>Betöltés...</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        <p>Nincs megjeleníthető rendelés.</p>
      </div>
    );
  }

  // Format date helper
  function formatDate(dateStr: string | null): string {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString("hu-HU");
  }

  return (
    <div style={{ padding: 40, fontFamily: "Arial, sans-serif" }}>
      <style>{`
        @media print {
          @page {
            margin: 20mm;
          }
          body {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          .page-break {
            page-break-after: always;
          }
          button {
            display: none;
          }
        }
      `}</style>

      <button
        onClick={() => window.print()}
        style={{
          padding: "10px 20px",
          marginBottom: 20,
          borderRadius: 8,
          border: "1px solid #ddd",
          background: "#4169e1",
          color: "white",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        Nyomtatás
      </button>

      {orders.map((order, index) => (
        <div key={order.id} className={index < orders.length - 1 ? "page-break" : ""}>
          <div style={{ marginBottom: 30 }}>
            <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 16 }}>
              Rendelés: {order.order_no}
            </h1>

            {/* Order Details Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 20px", marginBottom: 16 }}>
              <div style={{ fontSize: 14 }}>
                <strong>Part No:</strong> {order.part_no ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>NRC Number:</strong> {order.nrc_number ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Plane Registration:</strong> {order.plane_registration ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Ordered By:</strong> {order.ordered_by ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Zone:</strong> {order.zone ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Alt PN:</strong> {order.alt_pn ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Stock Deb:</strong> {order.stock_deb ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Státusz:</strong> {order.status}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Ordered Date:</strong> {formatDate(order.ordered_date)}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>ETA:</strong> {formatDate(order.eta)}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Vevő:</strong> {order.customer_name ?? "-"}
              </div>
              <div style={{ fontSize: 14 }}>
                <strong>Létrehozva:</strong> {new Date(order.created_at).toLocaleString("hu-HU")}
              </div>
            </div>

            {order.note && (
              <div style={{ fontSize: 14, marginTop: 12, padding: 10, background: "#f8f9fa", borderRadius: 6 }}>
                <strong>Megjegyzés:</strong> {order.note}
              </div>
            )}
          </div>

          <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>Tételek</h2>

          {order.items.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Nincs tétel.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 40 }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #000" }}>
                  <th style={{ padding: 10, textAlign: "left" }}>Termék</th>
                  <th style={{ padding: 10, textAlign: "right" }}>Darabszám</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id} style={{ borderBottom: "1px solid #ddd" }}>
                    <td style={{ padding: 10 }}>
                      {item.products ? `${item.products.sku} — ${item.products.name}` : item.product_id}
                    </td>
                    <td style={{ padding: 10, textAlign: "right", fontWeight: 700 }}>
                      {item.qty} db
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div style={{ marginTop: 40, fontSize: 12, opacity: 0.6, textAlign: "center" }}>
            Készlet & Rendelés Kezelő Rendszer
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PrintPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: "center" }}><p>Betöltés...</p></div>}>
      <PrintPageContent />
    </Suspense>
  );
}
