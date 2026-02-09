'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/app/lib/supabaseClient';
import {
  Order,
  OrderStatus,
  OrderFilters,
  SettingsValue,
  OrderRowColor,
} from '@/app/types/database';
import { StatusBadge } from '@/app/components/StatusBadge';
import { Pagination } from '@/app/components/Pagination';
import { OrdersToolbar } from '@/app/components/OrdersToolbar';
import { ExcelImport } from '@/app/components/ExcelImport';
import { OrderForm } from '@/app/components/OrderForm';

export default function OrdersListClient() {
  const router = useRouter();

  // State management
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [showExcelImport, setShowExcelImport] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 12;

  // Filters state
  const [filters, setFilters] = useState<OrderFilters>({
    search: '',
    dateRange: { start: null, end: null },
    status: 'ALL',
  });

  // Settings state
  const [settings, setSettings] = useState<SettingsValue>({
    fontSize: 'medium',
    fontColor: '#000000',
    rowColor: '#ffffff',
    statusFilter: 'ALL',
    dateRange: { start: null, end: null },
  });

  // Row colors (manual overrides)
  const [rowColors, setRowColors] = useState<Map<string, OrderRowColor>>(new Map());

  // Load orders with filtering and pagination
  async function loadOrders() {
    setLoading(true);
    setMsg(null);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.push('/login');
      return;
    }

    try {
      // Build query with filters
      let query = supabase.from('orders').select('*', { count: 'exact' });

      // Apply search filter
      if (filters.search.trim()) {
        const searchTerm = filters.search.trim();
        query = query.or(
          `part_no.ilike.%${searchTerm}%,nrc_number.ilike.%${searchTerm}%,plane_registration.ilike.%${searchTerm}%,ordered_by.ilike.%${searchTerm}%,note.ilike.%${searchTerm}%`
        );
      }

      // Apply date range filter
      if (filters.dateRange.start) {
        query = query.gte('ordered_date', filters.dateRange.start);
      }
      if (filters.dateRange.end) {
        query = query.lte('ordered_date', filters.dateRange.end);
      }

      // Apply status filter
      if (filters.status !== 'ALL') {
        query = query.eq('status', filters.status);
      }

      // Apply pagination
      const start = (currentPage - 1) * pageSize;
      const end = start + pageSize - 1;
      query = query.order('created_at', { ascending: false }).range(start, end);

      const { data, count, error } = await query;

      if (error) {
        setMsg(error.message);
        setOrders([]);
        setTotalCount(0);
      } else {
        setOrders((data as Order[]) || []);
        setTotalCount(count || 0);

        // Load row colors for these orders
        if (data && data.length > 0) {
          await loadRowColors(data.map((o) => o.id));
        }
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      setMsg('Hiba történt a rendelések betöltése során');
    }

    setLoading(false);
  }

  // Load custom row colors
  async function loadRowColors(orderIds: string[]) {
    if (orderIds.length === 0) return;

    const { data } = await supabase
      .from('order_row_colors')
      .select('*')
      .in('order_id', orderIds);

    if (data) {
      const colorMap = new Map<string, OrderRowColor>();
      data.forEach((color) => {
        colorMap.set(color.order_id, color as OrderRowColor);
      });
      setRowColors(colorMap);
    }
  }

  // Real-time subscriptions
  useEffect(() => {
    loadOrders();

    const channel = supabase
      .channel('orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        console.log('🔄 Order change:', payload);
        loadOrders();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, filters]);

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);

  // Settings management
  async function loadSettings() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .eq('setting_name', 'orders_list_preferences')
      .single();

    if (data) {
      setSettings(data.setting_value as SettingsValue);
      // Apply filters from settings
      if (data.setting_value.statusFilter) {
        setFilters((prev) => ({ ...prev, status: data.setting_value.statusFilter }));
      }
      if (data.setting_value.dateRange) {
        setFilters((prev) => ({ ...prev, dateRange: data.setting_value.dateRange }));
      }
    }
  }

  async function saveSettings() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // Include current filters in settings
    const settingsToSave = {
      ...settings,
      statusFilter: filters.status,
      dateRange: filters.dateRange,
    };

    const { error } = await supabase.from('user_settings').upsert({
      user_id: user.id,
      setting_name: 'orders_list_preferences',
      setting_value: settingsToSave,
    });

    if (error) {
      alert('Hiba történt a beállítások mentése során: ' + error.message);
    } else {
      alert('Beállítások sikeresen mentve!');
    }
  }

  function resetSettings() {
    setSettings({
      fontSize: 'medium',
      fontColor: '#000000',
      rowColor: '#ffffff',
      statusFilter: 'ALL',
      dateRange: { start: null, end: null },
    });
    setFilters({
      search: '',
      dateRange: { start: null, end: null },
      status: 'ALL',
    });
  }

  // Apply custom colors to selected rows
  async function applyColors() {
    if (selectedIds.size === 0) {
      alert('Válassz ki legalább egy rendelést!');
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const rowsToUpdate = Array.from(selectedIds).map((orderId) => ({
      order_id: orderId,
      user_id: user.id,
      background_color: settings.rowColor,
      text_color: settings.fontColor,
    }));

    const { error } = await supabase.from('order_row_colors').upsert(rowsToUpdate);

    if (error) {
      alert('Hiba történt a színek alkalmazása során: ' + error.message);
    } else {
      alert('Színek sikeresen alkalmazva!');
      loadOrders(); // Reload to show changes
    }
  }

  // Handlers
  function toggleSelect(id: string) {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  }

  function printSelected() {
    if (selectedIds.size === 0) {
      alert('Válassz ki legalább egy rendelést!');
      return;
    }
    const ids = Array.from(selectedIds).join(',');
    window.open(`/orders/print?ids=${ids}`, '_blank');
  }

  function handleOrderCreated(orderId: string) {
    setShowForm(false);
    loadOrders();
    // Optionally navigate to order detail
    // router.push(`/orders/${orderId}`);
  }

  // Get row styles based on custom colors or status
  function getRowStyle(order: Order): React.CSSProperties {
    const customColor = rowColors.get(order.id);
    const fontSize = settings.fontSize === 'small' ? 12 : settings.fontSize === 'large' ? 16 : 14;

    if (customColor) {
      return {
        backgroundColor: customColor.background_color || undefined,
        color: customColor.text_color || settings.fontColor,
        fontSize,
      };
    }

    // Default status-based colors (light backgrounds for rows)
    const statusRowColors: Record<OrderStatus, string> = {
      'Stock Deb': '#ffe6e6',
      'Stock Other Branch': '#fff3e0',
      'In Order': '#e3f2fd',
      CONFIRMED: '#f3e5f5',
      CANCELLED: '#ffebee',
      READY_TO_PICKUP: '#e8f5e9',
      PENDING: '#f5f5f5',
      'Particular Issue': '#ffe4e1',
      'Ready to Issue': '#e0f2f1',
      'Ready to Pick Up': '#f1f8f4',
      'Issued': '#e0f7fa',
    };

    return {
      backgroundColor: statusRowColors[order.status as OrderStatus] || '#ffffff',
      color: settings.fontColor,
      fontSize,
    };
  }

  // Format date
  function formatDate(dateStr: string | null): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('hu-HU');
  }

  const buttonStyle: React.CSSProperties = {
    padding: 10,
    border: '1px solid #ddd',
    borderRadius: 10,
    fontWeight: 700,
    cursor: 'pointer',
    background: 'white',
    fontSize: 14,
  };

  return (
    <main style={{ maxWidth: 1600, margin: '40px auto', padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800 }}>Rendelések</h1>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => router.push('/products')} style={buttonStyle}>
            Készlet
          </button>

          <button
            onClick={() => {
              setShowExcelImport((v) => !v);
              setShowForm(false);
            }}
            style={buttonStyle}
          >
            {showExcelImport ? 'Excel Bezárás' : 'Excel Import'}
          </button>

          <button
            onClick={() => {
              setShowForm((v) => !v);
              setShowExcelImport(false);
            }}
            style={buttonStyle}
          >
            {showForm ? 'Mégse' : 'Új rendelés'}
          </button>
        </div>
      </div>

      {msg && <p style={{ color: 'crimson', marginTop: 12 }}>{msg}</p>}

      {/* Excel Import Component */}
      {showExcelImport && <ExcelImport onImportComplete={loadOrders} />}

      {/* Order Form */}
      {showForm && <OrderForm onClose={() => setShowForm(false)} onSuccess={handleOrderCreated} />}

      {/* Toolbar with filters and settings */}
      <OrdersToolbar
        onSearch={(query) => {
          setFilters((prev) => ({ ...prev, search: query }));
          setCurrentPage(1);
        }}
        onDateRangeChange={(start, end) => {
          setFilters((prev) => ({ ...prev, dateRange: { start, end } }));
          setCurrentPage(1);
        }}
        onStatusFilterChange={(status) => {
          setFilters((prev) => ({ ...prev, status }));
          setCurrentPage(1);
        }}
        onPrint={printSelected}
        settings={settings}
        onSettingsChange={setSettings}
        onSaveSettings={saveSettings}
        onLoadSettings={loadSettings}
        onResetSettings={resetSettings}
        onApplyColors={applyColors}
      />

      {loading && <p style={{ marginTop: 16 }}>Betöltés...</p>}

      {!loading && orders.length === 0 && !showForm && !showExcelImport && (
        <p style={{ marginTop: 16, opacity: 0.8 }}>Nincs találat a megadott szűrőkkel.</p>
      )}

      {!loading && orders.length > 0 && (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', marginTop: 16, borderCollapse: 'collapse', minWidth: 1400 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid #ddd', background: '#f8f9fa' }}>
                  <th style={{ padding: 10, width: 40 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.size === orders.length && orders.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(new Set(orders.map((o) => o.id)));
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                    />
                  </th>
                  <th style={{ padding: 10, width: 80 }}>Print</th>
                  <th style={{ padding: 10, width: 40 }}>#</th>
                  <th style={{ padding: 10, width: 100 }}>Part No.</th>
                  <th style={{ padding: 10, width: 120 }}>NRC Number</th>
                  <th style={{ padding: 10, width: 140 }}>Ordered By</th>
                  <th style={{ padding: 10, width: 130 }}>Plane Registration</th>
                  <th style={{ padding: 10, width: 60 }}>Zone</th>
                  <th style={{ padding: 10, width: 150 }}>Note</th>
                  <th style={{ padding: 10, width: 100 }}>Alt PN</th>
                  <th style={{ padding: 10, width: 100 }}>Stock Deb.</th>
                  <th style={{ padding: 10, width: 110 }}>Ordered</th>
                  <th style={{ padding: 10, width: 110 }}>ETA</th>
                  <th style={{ padding: 10, width: 160 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order, index) => {
                  const rowNumber = (currentPage - 1) * pageSize + index + 1;
                  const rowStyle = getRowStyle(order);

                  return (
                    <tr
                      key={order.id}
                      style={{
                        ...rowStyle,
                        borderBottom: '1px solid #eee',
                        cursor: 'pointer',
                      }}
                      onClick={() => router.push(`/orders/${order.id}`)}
                    >
                      <td style={{ padding: 10 }} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(order.id)}
                          onChange={() => toggleSelect(order.id)}
                        />
                      </td>
                      <td style={{ padding: 10 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => window.open(`/orders/print?ids=${order.id}`, '_blank')}
                          style={{
                            padding: '6px 12px',
                            border: '1px solid #ddd',
                            borderRadius: 6,
                            background: 'white',
                            cursor: 'pointer',
                            fontSize: 12,
                          }}
                        >
                          🖨️ Print
                        </button>
                      </td>
                      <td style={{ padding: 10, fontWeight: 700 }}>{rowNumber}</td>
                      <td style={{ padding: 10 }}>{order.part_no || '-'}</td>
                      <td style={{ padding: 10 }}>{order.nrc_number || '-'}</td>
                      <td style={{ padding: 10 }}>{order.ordered_by || '-'}</td>
                      <td style={{ padding: 10 }}>{order.plane_registration || '-'}</td>
                      <td style={{ padding: 10, textAlign: 'center' }}>{order.zone || '-'}</td>
                      <td
                        style={{
                          padding: 10,
                          maxWidth: 150,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={order.note || ''}
                      >
                        {order.note || '-'}
                      </td>
                      <td style={{ padding: 10 }}>{order.alt_pn || '-'}</td>
                      <td style={{ padding: 10 }}>{order.stock_deb || '-'}</td>
                      <td style={{ padding: 10 }}>{formatDate(order.ordered_date)}</td>
                      <td style={{ padding: 10 }}>{formatDate(order.eta)}</td>
                      <td style={{ padding: 10 }} onClick={(e) => e.stopPropagation()}>
                        <StatusBadge orderId={order.id} status={order.status as OrderStatus} editable={true} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            pageSize={pageSize}
            totalItems={totalCount}
            onPageChange={(page) => {
              setCurrentPage(page);
              setSelectedIds(new Set()); // Clear selection on page change
            }}
          />
        </>
      )}
    </main>
  );
}
