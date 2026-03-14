'use client';

import React, { useState } from 'react';
import { supabase } from '@/app/lib/supabaseClient';

export default function RenumberOrdersPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);

  const addLog = (message: string) => {
    setLogs((prev) => [...prev, message]);
  };

  const renumberOrders = async () => {
    setLoading(true);
    setResult(null);
    setLogs([]);

    try {
      addLog('🔄 Fetching all orders...');

      // Get all orders sorted by creation date
      const { data: orders, error } = await supabase
        .from('orders')
        .select('id, order_no, created_at')
        .order('created_at', { ascending: true });

      if (error) {
        addLog(`❌ Error fetching orders: ${error.message}`);
        setResult('Failed to fetch orders');
        setLoading(false);
        return;
      }

      if (!orders || orders.length === 0) {
        addLog('ℹ️  No orders found');
        setResult('No orders found');
        setLoading(false);
        return;
      }

      addLog(`📊 Found ${orders.length} orders`);
      addLog('🔢 Renumbering orders...');

      // Update each order with a new sequential number
      let successCount = 0;
      let errorCount = 0;

      for (let i = 0; i < orders.length; i++) {
        const order = orders[i];
        const newOrderNo = String(i + 1);

        // Skip if already correct
        if (order.order_no === newOrderNo) {
          addLog(`✓ Order ${order.id.slice(0, 8)}: Already #${newOrderNo} - Skipped`);
          successCount++;
          continue;
        }

        const { error: updateError } = await supabase
          .from('orders')
          .update({ order_no: newOrderNo })
          .eq('id', order.id);

        if (updateError) {
          addLog(`❌ Order ${order.id.slice(0, 8)}: Failed to update - ${updateError.message}`);
          errorCount++;
        } else {
          addLog(`✓ Order ${order.id.slice(0, 8)}: ${order.order_no} → #${newOrderNo}`);
          successCount++;
        }
      }

      addLog('\n✅ Renumbering complete!');
      addLog(`   Success: ${successCount}`);
      addLog(`   Errors: ${errorCount}`);
      addLog(`   Total: ${orders.length}`);

      setResult(`Successfully renumbered ${successCount} orders!`);
    } catch (err: any) {
      addLog(`❌ Unexpected error: ${err.message}`);
      setResult('Unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: 40, maxWidth: 1200, margin: '0 auto' }}>
      <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 20 }}>
        Renumber Orders
      </h1>

      <div
        style={{
          background: '#fff3cd',
          border: '1px solid #ffc107',
          padding: 20,
          borderRadius: 8,
          marginBottom: 20,
        }}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>
          ⚠️ Warning: This will renumber ALL orders in the database sequentially (1, 2, 3...)
          based on their creation date.
        </p>
      </div>

      <button
        onClick={renumberOrders}
        disabled={loading}
        style={{
          padding: '12px 24px',
          background: loading ? '#ccc' : '#4169e1',
          color: 'white',
          border: 'none',
          borderRadius: 8,
          fontWeight: 700,
          fontSize: 16,
          cursor: loading ? 'not-allowed' : 'pointer',
          marginBottom: 20,
        }}
      >
        {loading ? '⏳ Renumbering...' : '🔢 Renumber All Orders'}
      </button>

      {result && (
        <div
          style={{
            background: '#d4edda',
            border: '1px solid #28a745',
            padding: 16,
            borderRadius: 8,
            marginBottom: 20,
            fontWeight: 600,
          }}
        >
          {result}
        </div>
      )}

      {logs.length > 0 && (
        <div
          style={{
            background: '#f8f9fa',
            border: '1px solid #ddd',
            borderRadius: 8,
            padding: 20,
            maxHeight: 500,
            overflow: 'auto',
          }}
        >
          <h3 style={{ marginTop: 0 }}>Logs:</h3>
          {logs.map((log, index) => (
            <div
              key={index}
              style={{
                fontFamily: 'monospace',
                fontSize: 13,
                marginBottom: 4,
                whiteSpace: 'pre-wrap',
              }}
            >
              {log}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
