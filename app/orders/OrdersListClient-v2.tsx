'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { Order, OrderStatus } from '@/app/types/database';
import * as XLSX from 'xlsx';

// Új státuszok teljes listája
const ALL_STATUSES: OrderStatus[] = [
  'PENDING',
  'Stock Deb',
  'Stock Other Branch',
  'In Order',
  'CONFIRMED',
  'Particular Issue',
  'Ready to Issue',
  'Ready to Pick Up',
  'Issued',
  'CANCELLED',
];

// Státusz színek
const STATUS_COLORS: Record<string, string> = {
  'PENDING': '#f5f5f5',
  'Stock Deb': '#ffe6e6',
  'Stock Other Branch': '#fff3e0',
  'In Order': '#e3f2fd',
  'CONFIRMED': '#f3e5f5',
  'Particular Issue': '#fff9c4',
  'Ready to Issue': '#c8e6c9',
  'Ready to Pick Up': '#81c784',
  'Issued': '#fff176',
  'CANCELLED': '#ffcdd2',
};

export default function OrdersListClientV2() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [editingCell, setEditingCell] = useState<{orderId: string, field: string} | null>(null);
  const [presence, setPresence] = useState<Map<string, {userId: string, userEmail: string}>>(new Map());

  // Current user
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Load current user
  useEffect(() => {
    supabase.auth.getUser().then(({data}) => {
      if (data.user) setCurrentUser(data.user);
    });
  }, []);

  // Load all orders (no pagination)
  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from('orders').select('*');

      // Apply search filter
      if (searchQuery.trim()) {
        query = query.or(
          `part_no.ilike.%${searchQuery}%,nrc_number.ilike.%${searchQuery}%,plane_registration.ilike.%${searchQuery}%,ordered_by.ilike.%${searchQuery}%`
        );
      }

      // Apply status filter
      if (statusFilter !== 'ALL') {
        query = query.eq('status', statusFilter);
      }

      query = query.order('created_at', { ascending: false });

      const { data, error } = await query;

      if (error) throw error;
      setOrders((data as Order[]) || []);
    } catch (error) {
      console.error('Error loading orders:', error);
    }
    setLoading(false);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Real-time subscriptions
  useEffect(() => {
    const channel = supabase
      .channel('orders-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        loadOrders();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadOrders]);

  // Presence tracking
  const updatePresence = useCallback(async (orderId: string) => {
    if (!currentUser) return;

    await supabase.from('order_presence').upsert({
      order_id: orderId,
      user_id: currentUser.id,
      user_email: currentUser.email,
      last_seen: new Date().toISOString(),
    });
  }, [currentUser]);

  const removePresence = useCallback(async (orderId: string) => {
    if (!currentUser) return;

    await supabase.from('order_presence').delete()
      .match({ order_id: orderId, user_id: currentUser.id });
  }, [currentUser]);

  // Load presence
  useEffect(() => {
    const loadPresence = async () => {
      const { data } = await supabase
        .from('order_presence')
        .select('*')
        .gte('last_seen', new Date(Date.now() - 5 * 60 * 1000).toISOString());

      if (data) {
        const presenceMap = new Map();
        data.forEach((p: any) => {
          if (p.user_id !== currentUser?.id) {
            presenceMap.set(p.order_id, { userId: p.user_id, userEmail: p.user_email });
          }
        });
        setPresence(presenceMap);
      }
    };

    loadPresence();
    const interval = setInterval(loadPresence, 10000); // Update every 10s

    return () => clearInterval(interval);
  }, [currentUser]);

  // Toggle row selection
  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  // Export to Excel
  const exportToExcel = () => {
    const selectedOrders = orders.filter(o => selectedIds.has(o.id));
    const dataToExport = selectedOrders.length > 0 ? selectedOrders : orders;

    const worksheet = XLSX.utils.json_to_sheet(dataToExport.map(o => ({
      'Order No': o.order_no,
      'Part No': o.part_no,
      'NRC Number': o.nrc_number,
      'Ordered By': o.ordered_by,
      'Plane Registration': o.plane_registration,
      'Zone': o.zone,
      'Note': o.note,
      'Alt PN': o.alt_pn,
      'Stock Deb': o.stock_deb,
      'Ordered Date': o.ordered_date,
      'ETA': o.eta,
      'Status': o.status,
    })));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Orders');
    XLSX.writeFile(workbook, `orders_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Update field with optimistic update (no reload to prevent jumping)
  const updateField = async (orderId: string, field: string, value: any) => {
    try {
      // Optimistic update
      setOrders(prevOrders =>
        prevOrders.map(o =>
          o.id === orderId ? { ...o, [field]: value } : o
        )
      );

      const { error } = await supabase
        .from('orders')
        .update({ [field]: value })
        .eq('id', orderId);

      if (error) throw error;
    } catch (error) {
      console.error('Error updating field:', error);
      alert('Error updating field');
      // Reload on error to get correct state
      loadOrders();
    }
  };

  // Handle cell click for editing
  const handleCellClick = (orderId: string, field: string) => {
    setEditingCell({ orderId, field });
    updatePresence(orderId);
  };

  // Handle cell blur (finish editing)
  const handleCellBlur = (orderId: string) => {
    setEditingCell(null);
    removePresence(orderId);
  };

  const buttonStyle: React.CSSProperties = {
    padding: 10,
    border: '1px solid #ddd',
    borderRadius: 8,
    fontWeight: 700,
    cursor: 'pointer',
    background: 'white',
    fontSize: 14,
  };

  return (
    <main style={{ maxWidth: '100%', margin: '20px', padding: 16 }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 20 }}>Orders</h1>

      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <input
          type="text"
          placeholder="Search..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            padding: 10,
            border: '1px solid #ddd',
            borderRadius: 8,
            flex: '1 1 200px',
            minWidth: 200,
          }}
        />

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'ALL')}
          style={{ ...buttonStyle }}
        >
          <option value="ALL">All</option>
          {ALL_STATUSES.map(status => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>

        <button onClick={exportToExcel} style={{ ...buttonStyle, background: '#4caf50', color: 'white' }}>
          📊 Export to Excel
        </button>
      </div>

      {loading && <p>Loading...</p>}

      {!loading && (
        <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 'calc(100vh - 200px)', border: '1px solid #ddd' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            minWidth: 2000,
            border: '1px solid #ddd'
          }}>
            <thead style={{ position: 'sticky', top: 0, background: '#f8f9fa', zIndex: 10 }}>
              <tr style={{ borderBottom: '2px solid #999' }}>
                <th style={{
                  padding: 10,
                  width: 40,
                  border: '1px solid #ddd',
                  resize: 'horizontal',
                  overflow: 'auto',
                  minWidth: 40
                }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.size === orders.length && orders.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(new Set(orders.map(o => o.id)));
                      } else {
                        setSelectedIds(new Set());
                      }
                    }}
                  />
                </th>
                <th style={{
                  padding: 10,
                  width: 60,
                  textAlign: 'left',
                  border: '1px solid #ddd',
                  resize: 'horizontal',
                  overflow: 'auto',
                  minWidth: 60
                }}>#</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 100 }}>Part No.</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 120 }}>NRC Number</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 140 }}>Ordered By</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 130 }}>Plane Reg.</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 60 }}>Zone</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Note</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 100 }}>Alt PN</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 100 }}>Stock Deb.</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 110 }}>Ordered Date</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 110 }}>ETA</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Status</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Mechanic Notes</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>EA Note</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Inspector Note</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>QA Note</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Supplier Info</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Tracking No</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Cost</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Priority</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Department</th>
                <th style={{ padding: 10, border: '1px solid #ddd', resize: 'horizontal', overflow: 'auto', minWidth: 150 }}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order, index) => {
                const isSelected = selectedIds.has(order.id);
                const hasPresence = presence.has(order.id);
                const bgColor = hasPresence
                  ? 'rgba(255, 255, 0, 0.1)'
                  : STATUS_COLORS[order.status as string] || '#ffffff';

                return (
                  <tr
                    key={order.id}
                    style={{
                      backgroundColor: bgColor,
                      borderBottom: '1px solid #ddd',
                      opacity: hasPresence ? 0.7 : 1,
                    }}
                  >
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(order.id)}
                      />
                    </td>
                    <td style={{ padding: 10, fontWeight: 700, border: '1px solid #ddd' }}>{index + 1}</td>
                    <EditableCell order={order} field="part_no" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="nrc_number" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="ordered_by" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="plane_registration" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="zone" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="note" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="alt_pn" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="stock_deb" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="ordered_date" type="date" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <EditableCell order={order} field="eta" type="date" editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} />
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>
                      <select
                        value={order.status || 'PENDING'}
                        onChange={(e) => {
                          e.stopPropagation();
                          updateField(order.id, 'status', e.target.value);
                        }}
                        style={{
                          padding: 8,
                          border: '1px solid #999',
                          borderRadius: 4,
                          background: 'white',
                          cursor: 'pointer',
                          width: '100%',
                        }}
                      >
                        {ALL_STATUSES.map(status => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                    </td>
                    {/* Placeholder columns */}
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                    <td style={{ padding: 10, border: '1px solid #ddd' }}>-</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ marginTop: 16, fontSize: 14, opacity: 0.7 }}>
        Total: {orders.length} orders
      </p>
    </main>
  );
}

// Editable Cell Component
function EditableCell({
  order,
  field,
  type = 'text',
  editing,
  onClick,
  onBlur,
  onUpdate
}: {
  order: Order;
  field: string;
  type?: 'text' | 'date';
  editing: {orderId: string, field: string} | null;
  onClick: (orderId: string, field: string) => void;
  onBlur: (orderId: string) => void;
  onUpdate: (orderId: string, field: string, value: any) => void;
}) {
  const isEditing = editing?.orderId === order.id && editing?.field === field;
  const value = (order as any)[field] || '';

  if (isEditing) {
    return (
      <td style={{ padding: 10, border: '1px solid #ddd' }}>
        <input
          type={type}
          defaultValue={value}
          autoFocus
          onBlur={(e) => {
            onUpdate(order.id, field, e.target.value);
            onBlur(order.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onUpdate(order.id, field, e.currentTarget.value);
              onBlur(order.id);
            } else if (e.key === 'Escape') {
              onBlur(order.id);
            }
          }}
          style={{
            width: '100%',
            padding: 6,
            border: '2px solid #4169e1',
            borderRadius: 4,
            outline: 'none',
          }}
        />
      </td>
    );
  }

  return (
    <td
      style={{ padding: 10, cursor: 'pointer', border: '1px solid #ddd' }}
      onClick={() => onClick(order.id, field)}
      title="Click to edit"
    >
      {value || '-'}
    </td>
  );
}
