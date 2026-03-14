'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { Order, OrderStatus, Zone } from '@/app/types/database';
import { OrderForm } from '@/app/components/OrderForm';

type FilterType = 'all' | 'ready-issued';

export default function CreateOrderPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedZone, setSelectedZone] = useState<Zone>('1');
  const [filterType, setFilterType] = useState<FilterType>('ready-issued');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [mechanicNotes, setMechanicNotes] = useState<Record<string, string>>({});
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch orders from database
  const fetchOrders = useCallback(async () => {
    setLoading(true);

    let query = supabase
      .from('orders')
      .select('*');

    // Filter by zone
    if (selectedZone) {
      query = query.eq('zone', selectedZone);
    }

    // Filter by status
    if (filterType === 'ready-issued') {
      query = query.in('status', ['Particular Issue', 'Ready to Pick Up', 'Issued']);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching orders:', error);
      setLoading(false);
      return;
    }

    // Sort by order_no numerically (1, 2, 3... not 1, 10, 11, 2...)
    const sortedOrders = (data || []).sort((a, b) => {
      const numA = parseInt(a.order_no) || 0;
      const numB = parseInt(b.order_no) || 0;
      return numA - numB;
    });

    setOrders(sortedOrders);
    setLoading(false);
  }, [selectedZone, filterType]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Subscribe to realtime changes
  useEffect(() => {
    const channel = supabase
      .channel('mechanic-orders-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchOrders]);

  const toggleRow = (orderId: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(orderId)) {
      newExpanded.delete(orderId);
    } else {
      newExpanded.add(orderId);
    }
    setExpandedRows(newExpanded);
  };

  const handleMechanicNoteChange = (orderId: string, value: string) => {
    setMechanicNotes(prev => ({ ...prev, [orderId]: value }));
  };

  const saveMechanicNote = async (orderId: string) => {
    const note = mechanicNotes[orderId];
    if (!note) return;

    const { error } = await supabase
      .from('orders')
      .update({ mechanic_notes: note })
      .eq('id', orderId);

    if (error) {
      console.error('Error saving mechanic note:', error);
      alert('Error saving note');
    } else {
      alert('Note saved successfully!');
      fetchOrders();
    }
  };

  const getStatusColor = (status: OrderStatus): string => {
    const colors: Record<string, string> = {
      'Particular Issue': '#ff6347',
      'Ready to Pick Up': '#3cb371',
      'Issued': '#00ced1',
    };
    return colors[status] || '#808080';
  };

  const zones: Zone[] = ['1', '2', '3', '4', '5'];

  // Filter orders by search query
  const filteredOrders = orders.filter(order => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      order.part_no?.toLowerCase().includes(query) ||
      order.nrc_number?.toLowerCase().includes(query) ||
      order.ordered_by?.toLowerCase().includes(query) ||
      order.plane_registration?.toLowerCase().includes(query) ||
      order.order_no?.toLowerCase().includes(query) ||
      order.mechanic_notes?.toLowerCase().includes(query)
    );
  });

  return (
    <div style={{ padding: 20, background: '#f5f5f5', minHeight: '100vh' }}>
      {/* Success Message Toast */}
      {showSuccessMessage && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            background: '#4caf50',
            color: 'white',
            padding: '16px 24px',
            borderRadius: 8,
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            zIndex: 9999,
            fontWeight: 600,
            fontSize: 16,
            animation: 'slideIn 0.3s ease-out',
          }}
        >
          ✅ Order created successfully!
        </div>
      )}

      <div style={{ maxWidth: 1600, margin: '0 auto' }}>
        {/* Header */}
        <div style={{
          background: 'white',
          padding: '20px 24px',
          borderRadius: 14,
          marginBottom: 20,
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Mechanic Orders</h1>
              <p style={{ fontSize: 14, color: '#666', margin: 0, marginTop: 4 }}>Zone {selectedZone}</p>
            </div>
            <button
              onClick={() => setShowNewOrderModal(true)}
              style={{
                padding: '10px 20px',
                background: '#4169e1',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
                transition: 'background 0.2s',
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#2952cc'}
              onMouseOut={(e) => e.currentTarget.style.background = '#4169e1'}
            >
              + New Order
            </button>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Zone Tabs */}
            <div style={{
              display: 'flex',
              gap: 4,
              background: '#f0f0f0',
              padding: 4,
              borderRadius: 8,
            }}>
              {zones.map((zone) => (
                <button
                  key={zone}
                  onClick={() => setSelectedZone(zone)}
                  style={{
                    padding: '8px 20px',
                    border: 'none',
                    background: selectedZone === zone ? 'white' : 'transparent',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: 14,
                    color: selectedZone === zone ? '#4169e1' : '#666',
                    boxShadow: selectedZone === zone ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    transition: 'all 0.2s',
                  }}
                >
                  {zone}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <input
              type="text"
              placeholder="Search orders..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                padding: '8px 12px',
                border: '1px solid #ddd',
                borderRadius: 6,
                fontSize: 14,
                outline: 'none',
                width: 200,
              }}
            />

            {/* Filter Radio Buttons */}
            <div style={{ display: 'flex', gap: 16, marginLeft: 'auto', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>
                <input
                  type="radio"
                  name="filter"
                  value="all"
                  checked={filterType === 'all'}
                  onChange={() => setFilterType('all')}
                  style={{ cursor: 'pointer' }}
                />
                All Orders
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>
                <input
                  type="radio"
                  name="filter"
                  value="ready-issued"
                  checked={filterType === 'ready-issued'}
                  onChange={() => setFilterType('ready-issued')}
                  style={{ cursor: 'pointer' }}
                />
                Ready/Issued Only
              </label>
            </div>
          </div>
        </div>

        {/* Table */}
        <div style={{
          background: 'white',
          borderRadius: 14,
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          overflow: 'hidden',
        }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#999' }}>
              Loading orders...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#999' }}>
              {searchQuery ? 'No orders match your search' : `No orders found for Zone ${selectedZone}`}
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: '#f9f9f9' }}>
                <tr>
                  <th style={headerStyle}></th>
                  <th style={headerStyle}>ORDER #</th>
                  <th style={headerStyle}>PART NUMBER</th>
                  <th style={headerStyle}>NRC NUMBER</th>
                  <th style={headerStyle}>ORDERED BY</th>
                  <th style={headerStyle}>PLANE REG</th>
                  <th style={headerStyle}>ZONE</th>
                  <th style={headerStyle}>QTY</th>
                  <th style={headerStyle}>ALT PN</th>
                  <th style={headerStyle}>STATUS</th>
                  <th style={headerStyle}>MECHANIC NOTE</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <React.Fragment key={order.id}>
                    {/* Main Row */}
                    <tr
                      onClick={() => toggleRow(order.id)}
                      style={{
                        borderBottom: '1px solid #f0f0f0',
                        cursor: 'pointer',
                        background: expandedRows.has(order.id) ? '#f9f9f9' : 'white',
                      }}
                      onMouseOver={(e) => {
                        if (!expandedRows.has(order.id)) {
                          e.currentTarget.style.background = '#f9f9f9';
                        }
                      }}
                      onMouseOut={(e) => {
                        if (!expandedRows.has(order.id)) {
                          e.currentTarget.style.background = 'white';
                        }
                      }}
                    >
                      <td style={cellStyle}>
                        <span style={{
                          display: 'inline-block',
                          marginRight: 8,
                          transition: 'transform 0.2s',
                          transform: expandedRows.has(order.id) ? 'rotate(90deg)' : 'rotate(0deg)',
                        }}>
                          ▶
                        </span>
                      </td>
                      <td style={{ ...cellStyle, fontWeight: 700, color: '#4169e1' }}>
                        #{order.order_no || order.id.slice(0, 8)}
                      </td>
                      <td style={cellStyle}>{order.part_no || '---'}</td>
                      <td style={cellStyle}>{order.nrc_number || '---'}</td>
                      <td style={cellStyle}>{order.ordered_by || '---'}</td>
                      <td style={cellStyle}>{order.plane_registration || '---'}</td>
                      <td style={cellStyle}>{order.zone || '---'}</td>
                      <td style={cellStyle}>{order.quantity || '---'}</td>
                      <td style={cellStyle}>{order.alt_pn || '---'}</td>
                      <td style={cellStyle}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: 6,
                          background: getStatusColor(order.status),
                          color: 'white',
                          fontSize: 12,
                          fontWeight: 800,
                          display: 'inline-block',
                        }}>
                          {order.status}
                        </span>
                      </td>
                      <td style={{ ...cellStyle, maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {order.mechanic_notes || '---'}
                      </td>
                    </tr>

                    {/* Details Row */}
                    {expandedRows.has(order.id) && (
                      <tr style={{ background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>
                        <td colSpan={11} style={{ padding: '16px 20px' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 12 }}>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <span style={{ fontSize: 12, fontWeight: 600, color: '#999', minWidth: 80 }}>Alt PN:</span>
                              <span style={{ fontSize: 14, color: '#333' }}>{order.alt_pn || '---'}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <span style={{ fontSize: 12, fontWeight: 600, color: '#999', minWidth: 80 }}>Notes:</span>
                              <span style={{ fontSize: 14, color: '#333' }}>{order.note || '---'}</span>
                            </div>
                          </div>
                          <div>
                            <label style={{ fontSize: 12, fontWeight: 600, color: '#999', display: 'block', marginBottom: 8 }}>
                              Mechanic Note:
                            </label>
                            <input
                              type="text"
                              value={mechanicNotes[order.id] ?? order.mechanic_notes ?? ''}
                              onChange={(e) => handleMechanicNoteChange(order.id, e.target.value)}
                              placeholder="Add your note here..."
                              style={{
                                width: '100%',
                                padding: 10,
                                border: '1px solid #ddd',
                                borderRadius: 8,
                                fontSize: 14,
                                outline: 'none',
                              }}
                              onFocus={(e) => e.target.style.borderColor = '#4169e1'}
                              onBlur={(e) => e.target.style.borderColor = '#ddd'}
                            />
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                saveMechanicNote(order.id);
                              }}
                              style={{
                                marginTop: 8,
                                padding: '8px 16px',
                                background: '#3cb371',
                                color: 'white',
                                border: 'none',
                                borderRadius: 6,
                                fontWeight: 600,
                                fontSize: 13,
                                cursor: 'pointer',
                              }}
                            >
                              Save Note
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* New Order Modal */}
      {showNewOrderModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setShowNewOrderModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: 14,
              padding: 24,
              maxWidth: 800,
              maxHeight: '90vh',
              overflow: 'auto',
              boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Create New Order</h2>
              <button
                onClick={() => setShowNewOrderModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: '#999',
                }}
              >
                ×
              </button>
            </div>
            <OrderForm
              onClose={() => setShowNewOrderModal(false)}
              onSuccess={(orderId) => {
                setShowNewOrderModal(false);
                setShowSuccessMessage(true);
                fetchOrders();
                setTimeout(() => {
                  setShowSuccessMessage(false);
                }, 1000);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

const headerStyle: React.CSSProperties = {
  padding: '14px 12px',
  textAlign: 'left',
  fontSize: 12,
  fontWeight: 700,
  color: '#666',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  borderBottom: '2px solid #e0e0e0',
};

const cellStyle: React.CSSProperties = {
  padding: 12,
  fontSize: 14,
  color: '#333',
};
