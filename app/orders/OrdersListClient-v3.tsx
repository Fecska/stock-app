'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { Order, OrderStatus } from '@/app/types/database';
import * as XLSX from 'xlsx';
import { useRouter } from 'next/navigation';

// Status list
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

// Status colors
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

export default function OrdersListClientV3() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [editingCell, setEditingCell] = useState<{orderId: string, field: string} | null>(null);
  const [presence, setPresence] = useState<Map<string, {userId: string, userEmail: string}>>(new Map());
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Row selection state
  const [selectedRowIndices, setSelectedRowIndices] = useState<Set<number>>(new Set());
  const [rowDragState, setRowDragState] = useState<{isDragging: boolean, startIndex: number} | null>(null);
  const justFinishedDraggingRef = useRef(false);

  // Delete all state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteCode, setDeleteCode] = useState('');
  const DELETE_SECRET_CODE = 'DELETE2024'; // Change this to your preferred code

  // Settings modals state
  const [showSettingsToolbar, setShowSettingsToolbar] = useState(false);
  const [showStatusColorsModal, setShowStatusColorsModal] = useState(false);
  const [showCellColorsModal, setShowCellColorsModal] = useState(false);
  const [showBackupsModal, setShowBackupsModal] = useState(false);
  const [customStatusColors, setCustomStatusColors] = useState<Record<string, string>>(STATUS_COLORS);
  const [selectedCellsForColoring, setSelectedCellsForColoring] = useState<Set<string>>(new Set());

  // Formatting toolbar state
  const [showFormattingToolbar, setShowFormattingToolbar] = useState(false);
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set()); // format: "orderId-field"
  const [cellDragState, setCellDragState] = useState<{isMouseDown: boolean, isDragging: boolean, startCell: string | null, anchorCell: string | null}>({ isMouseDown: false, isDragging: false, startCell: null, anchorCell: null });
  const [cellFormatting, setCellFormatting] = useState<Record<string, {fontSize?: number, fontWeight?: string, fontStyle?: string, textDecoration?: string, color?: string, backgroundColor?: string}>>({});

  // Column widths state
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({
    checkbox: 40,
    number: 60,
    part_no: 100,
    nrc_number: 120,
    ordered_by: 140,
    plane_registration: 130,
    zone: 60,
    note: 150,
    quantity: 80,
    alt_pn: 100,
    stock_deb: 100,
    ordered_date: 110,
    eta: 110,
    status: 150,
    mechanic_notes: 150,
    ea_note: 150,
    inspector_note: 150,
    qa_note: 150,
    supplier_info: 150,
    tracking_no: 150,
    cost: 150,
    priority: 150,
    department: 150,
    remarks: 150,
  });

  // Resizing state
  const [resizing, setResizing] = useState<{column: string, startX: number, startWidth: number} | null>(null);

  // Undo/Redo state
  const [history, setHistory] = useState<Order[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [clipboard, setClipboard] = useState<{cellId: string, value: any}[]>([]);

  // Column filters and multi-sort state
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [sortColumns, setSortColumns] = useState<{field: string, direction: 'asc' | 'desc'}[]>([]);
  const [showFiltersRow, setShowFiltersRow] = useState(false);

  // View management state
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());
  const [frozenColumns, setFrozenColumns] = useState<string[]>(['checkbox', 'number', 'part_no']);
  const [savedViews, setSavedViews] = useState<Record<string, {filters: Record<string, string>, sorts: {field: string, direction: 'asc' | 'desc'}[], hiddenColumns: string[], columnWidths: Record<string, number>}>>({});
  const [showViewManagementModal, setShowViewManagementModal] = useState(false);

  // Load current user, custom colors, and cell formatting
  useEffect(() => {
    supabase.auth.getUser().then(({data}) => {
      if (data.user) setCurrentUser(data.user);
    });

    // Load custom status colors from localStorage
    const savedColors = localStorage.getItem('customStatusColors');
    if (savedColors) {
      try {
        setCustomStatusColors(JSON.parse(savedColors));
      } catch (e) {
        console.error('Error loading custom status colors:', e);
      }
    }

    // Load cell formatting from localStorage
    const savedFormatting = localStorage.getItem('cellFormatting');
    if (savedFormatting) {
      try {
        setCellFormatting(JSON.parse(savedFormatting));
      } catch (e) {
        console.error('Error loading cell formatting:', e);
      }
    }

    // Load saved views from localStorage
    const savedViewsData = localStorage.getItem('savedViews');
    if (savedViewsData) {
      try {
        setSavedViews(JSON.parse(savedViewsData));
      } catch (e) {
        console.error('Error loading saved views:', e);
      }
    }
  }, []);

  // Load orders
  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from('orders').select('*');

      if (searchQuery.trim()) {
        query = query.or(
          `part_no.ilike.%${searchQuery}%,nrc_number.ilike.%${searchQuery}%,plane_registration.ilike.%${searchQuery}%,ordered_by.ilike.%${searchQuery}%`
        );
      }

      if (statusFilter !== 'ALL') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Sort by order_no numerically (1, 2, 3... not 1, 10, 11, 2...)
      const sortedOrders = ((data as Order[]) || []).sort((a, b) => {
        const numA = parseInt(a.order_no) || 0;
        const numB = parseInt(b.order_no) || 0;
        return numA - numB;
      });

      setOrders(sortedOrders);
    } catch (error) {
      console.error('Error loading orders:', error);
    }
    setLoading(false);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Real-time subscriptions with presence tracking
  useEffect(() => {
    if (!currentUser) return;

    let isSubscribed = true;
    let hasErrored = false;

    console.log('🔌 Setting up realtime subscription...');

    const channel = supabase
      .channel('orders-realtime', {
        config: {
          broadcast: { self: true },
          presence: { key: currentUser.id },
        },
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        if (!isSubscribed) return;
        console.log('📡 Realtime update received:', payload.eventType);
        // Reload orders on any database change
        setLoading(true);
        supabase.from('orders').select('*')
          .then(({ data, error }) => {
            if (!isSubscribed) return;
            if (error) {
              console.error('Error reloading orders:', error);
            } else {
              // Sort by order_no numerically
              const sortedOrders = ((data as Order[]) || []).sort((a, b) => {
                const numA = parseInt(a.order_no) || 0;
                const numB = parseInt(b.order_no) || 0;
                return numA - numB;
              });
              setOrders(sortedOrders);
            }
            setLoading(false);
          });
      })
      .on('presence', { event: 'sync' }, () => {
        if (!isSubscribed) return;
        const state = channel.presenceState();
        const newPresence = new Map<string, {userId: string, userEmail: string}>();
        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => {
            if (p.editing_cell) {
              newPresence.set(p.editing_cell, {
                userId: p.user_id,
                userEmail: p.user_email
              });
            }
          });
        });
        setPresence(newPresence);
      })
      .subscribe(async (status) => {
        if (!isSubscribed) return;

        if (status === 'SUBSCRIBED') {
          console.log('✅ Realtime connected successfully');
          hasErrored = false;
          try {
            await channel.track({
              user_id: currentUser.id,
              user_email: currentUser.email,
              online_at: new Date().toISOString(),
            });
          } catch (e) {
            console.error('Error tracking presence:', e);
          }
        } else if (status === 'CHANNEL_ERROR') {
          if (!hasErrored) {
            console.error('❌ Realtime connection failed. The app will still work, but real-time updates are disabled.');
            hasErrored = true;
          }
        } else if (status === 'TIMED_OUT') {
          if (!hasErrored) {
            console.warn('⏱️ Realtime connection timed out. Continuing without real-time updates.');
            hasErrored = true;
          }
        } else if (status === 'CLOSED') {
          console.log('🔌 Realtime connection closed');
        }
      });

    return () => {
      console.log('🔌 Cleaning up realtime subscription...');
      isSubscribed = false;
      supabase.removeChannel(channel);
    };
  }, [currentUser]);

  // Mouse handlers for resizing
  const handleMouseDown = (column: string, e: React.MouseEvent) => {
    e.preventDefault();
    setResizing({
      column,
      startX: e.clientX,
      startWidth: columnWidths[column]
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!resizing) return;

      const diff = e.clientX - resizing.startX;
      const newWidth = Math.max(50, resizing.startWidth + diff);

      setColumnWidths(prev => ({
        ...prev,
        [resizing.column]: newWidth
      }));
    };

    const handleMouseUp = () => {
      setResizing(null);
    };

    if (resizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizing]);

  // Row selection handlers
  const handleRowNumberMouseDown = (index: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRowDragState({ isDragging: true, startIndex: index });

    // Single click - toggle this row
    if (e.shiftKey) {
      // Shift+click: select range from last selected to this one
      const indices = Array.from(selectedRowIndices);
      if (indices.length > 0) {
        const lastIndex = Math.max(...indices);
        const start = Math.min(lastIndex, index);
        const end = Math.max(lastIndex, index);
        const newSelection = new Set(selectedRowIndices);
        for (let i = start; i <= end; i++) {
          newSelection.add(i);
        }
        setSelectedRowIndices(newSelection);
      } else {
        setSelectedRowIndices(new Set([index]));
      }
    } else if (e.ctrlKey || e.metaKey) {
      // Ctrl+click: toggle individual row
      const newSelection = new Set(selectedRowIndices);
      if (newSelection.has(index)) {
        newSelection.delete(index);
      } else {
        newSelection.add(index);
      }
      setSelectedRowIndices(newSelection);
    } else {
      // Regular click: select only this row
      setSelectedRowIndices(new Set([index]));
    }
  };

  // Clear selection when clicking outside row numbers
  const handleTableClick = (e: React.MouseEvent) => {
    // Don't clear if we just finished dragging
    if (justFinishedDraggingRef.current) {
      return;
    }

    // Only clear if not clicking on a row number cell
    const target = e.target as HTMLElement;
    if (!target.closest('[data-row-number]')) {
      setSelectedRowIndices(new Set());
    }
  };

  const handleRowNumberMouseEnter = (index: number) => {
    if (rowDragState?.isDragging) {
      // Calculate range from start to current
      const start = Math.min(rowDragState.startIndex, index);
      const end = Math.max(rowDragState.startIndex, index);
      const newSelection = new Set<number>();
      for (let i = start; i <= end; i++) {
        newSelection.add(i);
      }
      setSelectedRowIndices(newSelection);
    }
  };

  useEffect(() => {
    const handleMouseUp = () => {
      if (rowDragState?.isDragging) {
        setRowDragState(null);
        justFinishedDraggingRef.current = true;
        // Reset the flag after a short delay to allow click event to be processed
        setTimeout(() => {
          justFinishedDraggingRef.current = false;
        }, 100);
      }
    };

    if (rowDragState?.isDragging) {
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [rowDragState]);

  // Toggle selection
  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  // Delete all orders with security code
  const handleDeleteAll = async () => {
    if (deleteCode !== DELETE_SECRET_CODE) {
      alert('Incorrect security code! ❌');
      return;
    }

    try {
      // STEP 1: Create backup before deleting
      const { data: allOrders, error: fetchError } = await supabase
        .from('orders')
        .select('*');

      if (fetchError) throw fetchError;

      if (allOrders && allOrders.length > 0) {
        // Create backup JSON file with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupData = {
          backup_date: new Date().toISOString(),
          total_orders: allOrders.length,
          orders: allOrders
        };

        // Download backup as JSON file
        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `orders-backup-${timestamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        alert(`✅ Biztonsági mentés létrehozva: ${allOrders.length} rendelés mentve!`);

        // Wait a bit for download to start
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      // STEP 2: Delete all orders
      const { error } = await supabase
        .from('orders')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all rows

      if (error) throw error;

      alert('All orders deleted successfully! ✅');
      setShowDeleteModal(false);
      setDeleteCode('');
      loadOrders(); // Reload orders
    } catch (error) {
      console.error('Error deleting orders:', error);
      alert('Error deleting orders ❌');
    }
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
      'Quantity': o.quantity,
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

  // Print selected rows
  const handlePrint = () => {
    const selectedOrders = orders.filter(o => selectedIds.has(o.id));
    const dataToPrint = selectedOrders.length > 0 ? selectedOrders : orders;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print Orders</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #000; padding: 8px; text-align: left; }
            th { background-color: #f0f0f0; font-weight: bold; }
            h2 { margin-bottom: 10px; }
            @media print {
              button { display: none; }
            }
          </style>
        </head>
        <body>
          <h2>Orders Report</h2>
          <p>Date: ${new Date().toLocaleDateString()}</p>
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Part Number</th>
                <th>NRC Number</th>
                <th>Ordered By</th>
                <th>Quantity</th>
                <th>Alt Part Number</th>
                <th>Mechanic Note</th>
              </tr>
            </thead>
            <tbody>
              ${dataToPrint.map(order => `
                <tr>
                  <td>#${order.order_no || order.id.slice(0, 8)}</td>
                  <td>${order.part_no || '-'}</td>
                  <td>${order.nrc_number || '-'}</td>
                  <td>${order.ordered_by || '-'}</td>
                  <td>${order.quantity || '-'}</td>
                  <td>${order.alt_pn || '-'}</td>
                  <td>${order.mechanic_notes || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
  };

  // Update field
  const updateField = async (orderId: string, field: string, value: any) => {
    try {
      // Find the order being updated
      const order = orders.find(o => o.id === orderId);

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

      // PART NUMBER LEARNING: Save part_no -> alt_pn mapping
      if (field === 'alt_pn' && value && order?.part_no) {
        try {
          const partMappings = JSON.parse(localStorage.getItem('partNumberMappings') || '{}');
          partMappings[order.part_no.trim().toUpperCase()] = value.trim();
          localStorage.setItem('partNumberMappings', JSON.stringify(partMappings));
          console.log(`📚 Learned: ${order.part_no} -> ${value}`);
        } catch (e) {
          console.error('Error saving part number mapping:', e);
        }
      }

      // PART NUMBER LEARNING: Auto-fill alt_pn when part_no is entered
      if (field === 'part_no' && value) {
        try {
          const partMappings = JSON.parse(localStorage.getItem('partNumberMappings') || '{}');
          const learnedAltPn = partMappings[value.trim().toUpperCase()];

          if (learnedAltPn && !order?.alt_pn) {
            // Auto-fill the alt_pn field
            setOrders(prevOrders =>
              prevOrders.map(o =>
                o.id === orderId ? { ...o, alt_pn: learnedAltPn } : o
              )
            );

            await supabase
              .from('orders')
              .update({ alt_pn: learnedAltPn })
              .eq('id', orderId);

            console.log(`✨ Auto-filled alt_pn: ${learnedAltPn}`);
          }
        } catch (e) {
          console.error('Error auto-filling alt_pn:', e);
        }
      }
    } catch (error) {
      console.error('Error updating field:', error);
      alert('Error updating field');
      loadOrders();
    }
  };

  const handleCellClick = async (orderId: string, field: string) => {
    setEditingCell({ orderId, field });

    // Broadcast that this user is editing this cell
    if (currentUser) {
      const channel = supabase.channel('orders-realtime');
      await channel.track({
        user_id: currentUser.id,
        user_email: currentUser.email,
        editing_cell: `${orderId}-${field}`,
        online_at: new Date().toISOString(),
      });
    }
  };

  const handleCellBlur = async (orderId: string) => {
    setEditingCell(null);

    // Broadcast that this user stopped editing
    if (currentUser) {
      const channel = supabase.channel('orders-realtime');
      await channel.track({
        user_id: currentUser.id,
        user_email: currentUser.email,
        editing_cell: null,
        online_at: new Date().toISOString(),
      });
    }
  };

  // Field names for rectangular selection
  const fieldNames = ['part_no', 'nrc_number', 'ordered_by', 'plane_registration', 'zone', 'note', 'quantity', 'alt_pn', 'stock_deb', 'eta', 'mechanic_notes', 'ea_note', 'inspector_note', 'qa_note', 'supplier_info', 'tracking_no', 'cost', 'priority', 'department', 'remarks'];

  // Excel-like RECTANGULAR cell selection handlers
  const handleCellMouseDown = (cellId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Shift+click: extend selection from anchor to clicked cell
    if (e.shiftKey && cellDragState.anchorCell) {
      const [startOrderId, startField] = cellDragState.anchorCell.split('___');
      const [currentOrderId, currentField] = cellId.split('___');

      const startOrderIndex = orders.findIndex(o => o.id === startOrderId);
      const currentOrderIndex = orders.findIndex(o => o.id === currentOrderId);
      const startFieldIndex = fieldNames.indexOf(startField);
      const currentFieldIndex = fieldNames.indexOf(currentField);

      if (startOrderIndex !== -1 && currentOrderIndex !== -1 && startFieldIndex !== -1 && currentFieldIndex !== -1) {
        const minRow = Math.min(startOrderIndex, currentOrderIndex);
        const maxRow = Math.max(startOrderIndex, currentOrderIndex);
        const minCol = Math.min(startFieldIndex, currentFieldIndex);
        const maxCol = Math.max(startFieldIndex, currentFieldIndex);

        const rectangularCells = new Set<string>();
        for (let row = minRow; row <= maxRow; row++) {
          for (let col = minCol; col <= maxCol; col++) {
            const order = orders[row];
            const field = fieldNames[col];
            rectangularCells.add(`${order.id}-${field}`);
          }
        }
        setSelectedCells(rectangularCells);
      }
      return;
    }

    // Regular click: start potential drag
    setCellDragState({ isMouseDown: true, isDragging: false, startCell: cellId, anchorCell: cellId });
    setSelectedCells(new Set([cellId]));
  };

  const handleCellMouseEnter = (cellId: string) => {
    // Only start dragging if mouse is down and we've moved to a different cell
    if (cellDragState.isMouseDown && cellDragState.startCell && cellId !== cellDragState.startCell) {
      // Mark as dragging if not already
      if (!cellDragState.isDragging) {
        setCellDragState(prev => ({ ...prev, isDragging: true }));
      }

      // Parse start and current cell IDs
      const [startOrderId, startField] = cellDragState.startCell.split('___');
      const [currentOrderId, currentField] = cellId.split('___');

      // Find indices in orders
      const startOrderIndex = orders.findIndex(o => o.id === startOrderId);
      const currentOrderIndex = orders.findIndex(o => o.id === currentOrderId);
      const startFieldIndex = fieldNames.indexOf(startField);
      const currentFieldIndex = fieldNames.indexOf(currentField);

      if (startOrderIndex === -1 || currentOrderIndex === -1 || startFieldIndex === -1 || currentFieldIndex === -1) return;

      // Calculate rectangular range
      const minRow = Math.min(startOrderIndex, currentOrderIndex);
      const maxRow = Math.max(startOrderIndex, currentOrderIndex);
      const minCol = Math.min(startFieldIndex, currentFieldIndex);
      const maxCol = Math.max(startFieldIndex, currentFieldIndex);

      // Select all cells in the rectangle
      const rectangularCells = new Set<string>();
      for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
          const order = orders[row];
          const field = fieldNames[col];
          rectangularCells.add(`${order.id}-${field}`);
        }
      }

      setSelectedCells(rectangularCells);
    }
  };

  useEffect(() => {
    const handleMouseUp = () => {
      if (cellDragState.isMouseDown) {
        // If we were just clicking (not dragging), the selection is already set to just that one cell
        // If we were dragging, the rectangular selection is already set
        // Either way, just reset the drag state
        setCellDragState({ isMouseDown: false, isDragging: false, startCell: null, anchorCell: cellDragState.anchorCell });

        // Ensure document has focus so keyboard shortcuts work immediately
        if (document.activeElement && (document.activeElement as HTMLElement).blur) {
          (document.activeElement as HTMLElement).blur();
        }
        document.body.focus();
      }
    };

    if (cellDragState.isMouseDown) {
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [cellDragState]);

  // Keyboard shortcuts (Ctrl+C/V/Z/Y/S/F/A)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in an input/textarea
      const target = e.target as HTMLElement;
      const isInputField = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && !isInputField) {
        switch (e.key.toLowerCase()) {
          case 'c': // Copy selected cells
            e.preventDefault();
            console.log('🔵 Ctrl+C pressed. Selected cells:', selectedCells.size);

            if (selectedCells.size > 0) {
              const copiedData: {cellId: string, value: any}[] = [];
              console.log('🔍 Available order IDs (first 5):', orders.slice(0, 5).map(o => ({ id: o.id, type: typeof o.id })));

              selectedCells.forEach(cellId => {
                console.log('  📌 CellId:', cellId);
                const [orderId, field] = cellId.split('___');
                console.log('  📌 Parsed - OrderId:', orderId, 'Type:', typeof orderId, 'Field:', field);

                const order = orders.find(o => {
                  const match = String(o.id) === String(orderId);
                  console.log('    Comparing:', o.id, '===', orderId, '→', match);
                  return match;
                });

                console.log('  📌 Order found:', !!order);

                if (order) {
                  const value = (order as any)[field];
                  console.log(`  ✅ Cell ${field}:`, value);
                  copiedData.push({ cellId, value });
                } else {
                  console.error('  ❌ Order not found for orderId:', orderId);
                }
              });

              // Save to internal clipboard
              setClipboard(copiedData);
              console.log('📋 Internal clipboard set:', copiedData);

              // Also copy to system clipboard as tab-separated values
              const textToCopy = copiedData.map(d => {
                const val = d.value;
                // Convert to string, handle null/undefined
                return val !== null && val !== undefined ? String(val) : '';
              }).join('\t');

              console.log('📝 Text to copy:', textToCopy);

              // Try to copy to system clipboard
              if (textToCopy.trim() === '') {
                alert('⚠️ Selected cells are empty! Nothing to copy.');
                return;
              }

              navigator.clipboard.writeText(textToCopy).then(() => {
                console.log('✅ Successfully copied to system clipboard');
                alert(`📋 Copied ${selectedCells.size} cells!\nContent: "${textToCopy.substring(0, 50)}${textToCopy.length > 50 ? '...' : ''}"`);
              }).catch((err) => {
                console.error('❌ Clipboard write failed:', err);
                alert(`📋 Copied ${selectedCells.size} cells to internal clipboard!\nContent: "${textToCopy.substring(0, 50)}${textToCopy.length > 50 ? '...' : ''}"\n(System clipboard not available)`);
              });
            } else {
              alert('⚠️ Please select cells first!');
            }
            break;

          case 'v': // Paste from clipboard (internal or Excel/system clipboard)
            e.preventDefault();
            console.log('🔵 Ctrl+V pressed. Selected cells:', selectedCells.size, 'Clipboard:', clipboard.length);

            // Check if we have anything to paste
            if (selectedCells.size === 0) {
              alert('⚠️ Please select cells first!');
              return;
            }

            // Prefer internal clipboard (for copying within the same page)
            if (clipboard.length > 0) {
              console.log('📋 Using internal clipboard:', clipboard);

              // Use internal clipboard
              const selectedArray = Array.from(selectedCells);
              const updateMap = new Map<string, any>();

              selectedArray.forEach((cellId, index) => {
                const [orderId, field] = cellId.split('___');
                const clipboardValue = clipboard[index % clipboard.length]?.value;

                console.log(`  Pasting into ${field}:`, clipboardValue);

                if (clipboardValue !== undefined) {
                  if (!updateMap.has(orderId)) {
                    updateMap.set(orderId, {});
                  }
                  updateMap.get(orderId)[field] = clipboardValue;
                }
              });

              // Save current state for undo
              setHistory(prev => [...prev.slice(0, historyIndex + 1), JSON.parse(JSON.stringify(orders))]);
              setHistoryIndex(prev => prev + 1);

              // Update local state
              setOrders(prevOrders =>
                prevOrders.map(order => {
                  const updates = updateMap.get(order.id);
                  return updates ? { ...order, ...updates } : order;
                })
              );

              // Update database
              (async () => {
                try {
                  for (const [orderId, fields] of updateMap.entries()) {
                    for (const [field, value] of Object.entries(fields)) {
                      await supabase
                        .from('orders')
                        .update({ [field]: value })
                        .eq('id', orderId);
                    }
                  }
                  alert(`✅ Pasted into ${selectedArray.length} cells!`);
                } catch (error) {
                  console.error('Paste error:', error);
                  alert('❌ Error during paste operation.');
                }
              })();
              return;
            }

            // If no internal clipboard, try system clipboard (for Excel paste)
            navigator.clipboard.readText().then(async (clipboardText) => {
              const hasSystemClipboard = clipboardText && clipboardText.trim().length > 0;

              if (!hasSystemClipboard) {
                alert('⚠️ Clipboard is empty!');
                return;
              }

              // Save current state for undo
              setHistory(prev => [...prev.slice(0, historyIndex + 1), JSON.parse(JSON.stringify(orders))]);
              setHistoryIndex(prev => prev + 1);

              const selectedArray = Array.from(selectedCells);
              const updateMap = new Map<string, any>();

              // Prefer system clipboard (for Excel/external paste)
              if (hasSystemClipboard) {
                // Split by rows (newlines) and columns (tabs)
                const rows = clipboardText.split('\n').filter(row => row.trim());
                const values: string[] = [];

                // Flatten the 2D data into a 1D array
                rows.forEach(row => {
                  const cols = row.split('\t');
                  values.push(...cols);
                });

                // Apply values to selected cells
                selectedArray.forEach((cellId, index) => {
                  const [orderId, field] = cellId.split('___');
                  const value = values[index % values.length] || '';

                  if (!updateMap.has(orderId)) {
                    updateMap.set(orderId, {});
                  }
                  updateMap.get(orderId)[field] = value;
                });
              }

              // Update local state
              setOrders(prevOrders =>
                prevOrders.map(order => {
                  const updates = updateMap.get(order.id);
                  return updates ? { ...order, ...updates } : order;
                })
              );

              // Update database
              try {
                for (const [orderId, fields] of updateMap.entries()) {
                  for (const [field, value] of Object.entries(fields)) {
                    await supabase
                      .from('orders')
                      .update({ [field]: value })
                      .eq('id', orderId);
                  }
                }
                alert(`✅ Pasted into ${selectedArray.length} cells!`);
              } catch (error) {
                console.error('Paste error:', error);
                alert('❌ Error during paste operation.');
              }
            }).catch(() => {
              // If system clipboard read fails, try internal clipboard
              if (clipboard.length > 0) {
                const selectedArray = Array.from(selectedCells);
                const updateMap = new Map<string, any>();

                selectedArray.forEach((cellId, index) => {
                  const [orderId, field] = cellId.split('___');
                  const clipboardValue = clipboard[index % clipboard.length]?.value;

                  if (clipboardValue !== undefined) {
                    if (!updateMap.has(orderId)) {
                      updateMap.set(orderId, {});
                    }
                    updateMap.get(orderId)[field] = clipboardValue;
                  }
                });

                setOrders(prevOrders =>
                  prevOrders.map(order => {
                    const updates = updateMap.get(order.id);
                    return updates ? { ...order, ...updates } : order;
                  })
                );

                (async () => {
                  try {
                    for (const [orderId, fields] of updateMap.entries()) {
                      for (const [field, value] of Object.entries(fields)) {
                        await supabase
                          .from('orders')
                          .update({ [field]: value })
                          .eq('id', orderId);
                      }
                    }
                    alert(`✅ Pasted into ${selectedArray.length} cells!`);
                  } catch (error) {
                    console.error('Paste error:', error);
                    alert('❌ Error during paste operation.');
                  }
                })();
              } else {
                alert('⚠️ Clipboard is empty!');
              }
            });
            break;

          case 'z': // Undo
            e.preventDefault();
            if (historyIndex > 0) {
              setHistoryIndex(prev => prev - 1);
              setOrders(history[historyIndex - 1]);
              alert('↩️ Undo!');
            }
            break;

          case 'y': // Redo
            e.preventDefault();
            if (historyIndex < history.length - 1) {
              setHistoryIndex(prev => prev + 1);
              setOrders(history[historyIndex + 1]);
              alert('↪️ Redo!');
            }
            break;

          case 's': // Save formatting to localStorage
            e.preventDefault();
            localStorage.setItem('cellFormatting', JSON.stringify(cellFormatting));
            localStorage.setItem('customStatusColors', JSON.stringify(customStatusColors));
            alert('💾 Settings saved!');
            break;

          case 'f': // Focus search
            e.preventDefault();
            const searchInput = document.querySelector('input[placeholder="Search..."]') as HTMLInputElement;
            if (searchInput) {
              searchInput.focus();
              searchInput.select();
            }
            break;

          case 'a': // Select all cells
            e.preventDefault();
            const allCells = new Set<string>();
            const fieldNames = ['part_no', 'nrc_number', 'ordered_by', 'plane_registration', 'zone', 'note', 'quantity', 'alt_pn', 'stock_deb', 'eta', 'mechanic_notes', 'ea_note', 'inspector_note', 'qa_note', 'supplier_info', 'tracking_no', 'cost', 'priority', 'department', 'remarks'];
            orders.forEach(order => {
              fieldNames.forEach(field => {
                allCells.add(`${order.id}-${field}`);
              });
            });
            setSelectedCells(allCells);
            setShowFormattingToolbar(true);
            alert(`✅ Selected ${allCells.size} cells!`);
            break;

          default:
            break;
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedCells, clipboard, orders, history, historyIndex, cellFormatting, customStatusColors]);

  const buttonStyle: React.CSSProperties = {
    padding: 10,
    border: '1px solid #ddd',
    borderRadius: 8,
    fontWeight: 700,
    cursor: 'pointer',
    background: 'white',
    fontSize: 14,
  };

  // Helper to get column visibility style
  const getColumnStyle = (column: string): React.CSSProperties => {
    return hiddenColumns.has(column) ? { display: 'none' } : {};
  };

  // Handle column sorting
  const handleColumnSort = (field: string) => {
    setSortColumns(prev => {
      const existing = prev.find(s => s.field === field);
      if (existing) {
        // Toggle direction or remove
        if (existing.direction === 'asc') {
          return prev.map(s => s.field === field ? { ...s, direction: 'desc' as const } : s);
        } else {
          return prev.filter(s => s.field !== field);
        }
      } else {
        // Add new sort
        return [...prev, { field, direction: 'asc' as const }];
      }
    });
  };

  // Resizable and sortable column header
  const ResizableHeader = ({ column, children, width, sortable = true }: { column: string, children: React.ReactNode, width: number, sortable?: boolean }) => {
    const sortInfo = sortColumns.find(s => s.field === column);
    const sortIndex = sortColumns.findIndex(s => s.field === column);
    const isHidden = hiddenColumns.has(column);

    return (
      <th style={{
        padding: 10,
        width,
        border: '1px solid #ddd',
        position: 'relative',
        textAlign: 'left',
        userSelect: 'none',
        cursor: sortable ? 'pointer' : 'default',
        background: sortInfo ? '#e3f2fd' : 'transparent',
        display: isHidden ? 'none' : undefined
      }}
      onClick={() => sortable && handleColumnSort(column)}
      title={sortable ? 'Click to sort' : undefined}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {children}
          {sortInfo && (
            <span style={{ fontSize: 12, fontWeight: 'bold', color: '#1976d2' }}>
              {sortInfo.direction === 'asc' ? '↑' : '↓'}
              {sortColumns.length > 1 && <sup>{sortIndex + 1}</sup>}
            </span>
          )}
        </div>
        <div
          onMouseDown={(e) => {
            e.stopPropagation();
            handleMouseDown(column, e);
          }}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: 5,
            cursor: 'col-resize',
            background: resizing?.column === column ? '#4169e1' : 'transparent',
            zIndex: 1,
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#4169e1'}
          onMouseLeave={(e) => {
            if (!resizing) e.currentTarget.style.background = 'transparent';
          }}
        />
      </th>
    );
  };

  // Apply column filters
  let filteredOrders = orders.filter(order => {
    // Apply search query filter
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch = Object.values(order).some(val =>
        String(val).toLowerCase().includes(searchLower)
      );
      if (!matchesSearch) return false;
    }

    // Apply status filter
    if (statusFilter !== 'ALL' && order.status !== statusFilter) {
      return false;
    }

    // Apply column-specific filters
    for (const [field, filterValue] of Object.entries(columnFilters)) {
      if (filterValue && filterValue.trim() !== '') {
        const orderValue = String((order as any)[field] || '').toLowerCase();
        const filter = filterValue.toLowerCase();
        if (!orderValue.includes(filter)) {
          return false;
        }
      }
    }

    return true;
  });

  // Apply multi-sort
  if (sortColumns.length > 0) {
    filteredOrders = [...filteredOrders].sort((a, b) => {
      for (const { field, direction } of sortColumns) {
        const aVal = (a as any)[field] || '';
        const bVal = (b as any)[field] || '';

        let comparison = 0;
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          comparison = aVal - bVal;
        } else {
          comparison = String(aVal).localeCompare(String(bVal));
        }

        if (comparison !== 0) {
          return direction === 'asc' ? comparison : -comparison;
        }
      }
      return 0;
    });
  }

  // Calculate display rows with empty placeholders
  const minRows = 50;
  const extraRows = 25;
  const totalDisplayRows = filteredOrders.length === 0
    ? minRows
    : Math.max(minRows, filteredOrders.length + extraRows);

  const displayRows: (Order | null)[] = [
    ...filteredOrders,
    ...Array(Math.max(0, totalDisplayRows - filteredOrders.length)).fill(null)
  ];

  return (
    <main style={{ maxWidth: '100%', margin: '20px', padding: 16, backgroundColor: '#ffffff', minHeight: '100vh' }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 20, color: '#000000' }}>Orders</h1>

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

        <button onClick={handlePrint} style={{ ...buttonStyle, background: '#ffd700', color: 'black', fontWeight: 800 }}>
          🖨️ Print
        </button>

        <button onClick={() => setShowDeleteModal(true)} style={{ ...buttonStyle, background: '#f44336', color: 'white', fontWeight: 800 }}>
          🗑️ Delete All Orders
        </button>

        <button onClick={() => setShowSettingsToolbar(prev => !prev)} style={{ ...buttonStyle, background: '#2196F3', color: 'white', fontWeight: 800 }}>
          ⚙️ Settings {showSettingsToolbar ? '▲' : '▼'}
        </button>

        <button onClick={() => setShowFormattingToolbar(prev => !prev)} style={{ ...buttonStyle, background: '#9c27b0', color: 'white', fontWeight: 800 }}>
          🎨 Format {showFormattingToolbar ? '▲' : '▼'}
        </button>

        <button onClick={() => setShowFiltersRow(prev => !prev)} style={{ ...buttonStyle, background: '#ff9800', color: 'white', fontWeight: 800 }}>
          🔍 Filters {showFiltersRow ? '▲' : '▼'}
        </button>

        <button onClick={() => {
          setSortColumns([]);
          setColumnFilters({});
          alert('✅ Filters and sorting cleared!');
        }} style={{ ...buttonStyle, background: '#607d8b', color: 'white', fontWeight: 800 }}>
          🗑️ Clear Filters
        </button>

        <button onClick={() => setShowViewManagementModal(true)} style={{ ...buttonStyle, background: '#00bcd4', color: 'white', fontWeight: 800 }}>
          👁️ View Management
        </button>
      </div>

      {/* Formatting Toolbar - Excel-like formatting */}
      {showFormattingToolbar && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, padding: 12, background: '#f3e5f5', borderRadius: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, marginRight: 8 }}>{selectedCells.size} cells selected</span>

          <select onChange={(e) => {
            const size = parseInt(e.target.value);
            selectedCells.forEach(cellId => {
              setCellFormatting(prev => ({ ...prev, [cellId]: { ...prev[cellId], fontSize: size } }));
            });
            localStorage.setItem('cellFormatting', JSON.stringify(cellFormatting));
          }} style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid #ddd', cursor: 'pointer' }}>
            <option value="">Font Size</option>
            <option value="10">10px</option>
            <option value="12">12px</option>
            <option value="14">14px (default)</option>
            <option value="16">16px</option>
            <option value="18">18px</option>
            <option value="20">20px</option>
          </select>

          <button onClick={() => {
            selectedCells.forEach(cellId => {
              const current = cellFormatting[cellId]?.fontWeight;
              setCellFormatting(prev => ({ ...prev, [cellId]: { ...prev[cellId], fontWeight: current === 'bold' ? 'normal' : 'bold' } }));
            });
          }} style={{ padding: '6px 12px', border: '1px solid #ddd', borderRadius: 6, fontWeight: 'bold', cursor: 'pointer', background: 'white' }}>
            B
          </button>

          <button onClick={() => {
            selectedCells.forEach(cellId => {
              const current = cellFormatting[cellId]?.fontStyle;
              setCellFormatting(prev => ({ ...prev, [cellId]: { ...prev[cellId], fontStyle: current === 'italic' ? 'normal' : 'italic' } }));
            });
          }} style={{ padding: '6px 12px', border: '1px solid #ddd', borderRadius: 6, fontStyle: 'italic', cursor: 'pointer', background: 'white' }}>
            I
          </button>

          <button onClick={() => {
            selectedCells.forEach(cellId => {
              const current = cellFormatting[cellId]?.textDecoration;
              setCellFormatting(prev => ({ ...prev, [cellId]: { ...prev[cellId], textDecoration: current === 'underline' ? 'none' : 'underline' } }));
            });
          }} style={{ padding: '6px 12px', border: '1px solid #ddd', borderRadius: 6, textDecoration: 'underline', cursor: 'pointer', background: 'white' }}>
            U
          </button>

          <input type="color" onChange={(e) => {
            selectedCells.forEach(cellId => {
              setCellFormatting(prev => ({ ...prev, [cellId]: { ...prev[cellId], color: e.target.value } }));
            });
          }} title="Text Color" style={{ width: 40, height: 32, cursor: 'pointer', border: '1px solid #ddd', borderRadius: 6 }} />

          <input type="color" onChange={(e) => {
            selectedCells.forEach(cellId => {
              setCellFormatting(prev => ({ ...prev, [cellId]: { ...prev[cellId], backgroundColor: e.target.value } }));
            });
          }} title="Background Color" style={{ width: 40, height: 32, cursor: 'pointer', border: '1px solid #ddd', borderRadius: 6 }} />

          <button onClick={() => {
            selectedCells.forEach(cellId => {
              setCellFormatting(prev => {
                const newFormatting = { ...prev };
                delete newFormatting[cellId];
                return newFormatting;
              });
            });
            localStorage.setItem('cellFormatting', JSON.stringify(cellFormatting));
            alert('Formatting cleared! ✅');
          }} style={{ padding: '6px 12px', border: '1px solid #ddd', borderRadius: 6, cursor: 'pointer', background: '#ff5722', color: 'white', fontWeight: 600 }}>
            🗑️ Clear Format
          </button>

          <button onClick={() => {
            localStorage.setItem('cellFormatting', JSON.stringify(cellFormatting));
            alert('Formatting saved! ✅');
          }} style={{ padding: '6px 12px', border: '1px solid #ddd', borderRadius: 6, cursor: 'pointer', background: '#4caf50', color: 'white', fontWeight: 600 }}>
            💾 Save
          </button>
        </div>
      )}

      {/* Settings Toolbar - Expandable */}
      {showSettingsToolbar && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 16, padding: 12, background: '#f0f8ff', borderRadius: 8, flexWrap: 'wrap' }}>
          <button onClick={() => {
            const json = JSON.stringify(orders, null, 2);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `orders-export-${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }} style={{ ...buttonStyle, background: '#8e44ad', color: 'white' }}>
            💾 Save As JSON
          </button>

          <button onClick={() => setShowStatusColorsModal(true)} style={{ ...buttonStyle, background: '#e67e22', color: 'white' }}>
            🎨 Status Colors
          </button>

          <button onClick={() => setShowCellColorsModal(true)} style={{ ...buttonStyle, background: '#16a085', color: 'white' }}>
            🖍️ Cell Colors
          </button>

          <button onClick={() => setShowBackupsModal(true)} style={{ ...buttonStyle, background: '#34495e', color: 'white' }}>
            📦 Backups
          </button>
        </div>
      )}

      {loading && <p>Loading...</p>}

      {!loading && (
        <div
          tabIndex={0}
          style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 'calc(100vh - 200px)', border: '1px solid #ddd', outline: 'none' }}
          onClick={(e) => {
            handleTableClick(e);
            // Ensure this div has focus for keyboard shortcuts
            e.currentTarget.focus();
          }}
        >
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: '1px solid #ddd',
            tableLayout: 'fixed'
          }}>
            <thead style={{ position: 'sticky', top: 0, background: '#f8f9fa', zIndex: 10 }}>
              <tr style={{ borderBottom: '2px solid #999' }}>
                <ResizableHeader column="checkbox" width={columnWidths.checkbox} sortable={false}>
                  <input
                    type="checkbox"
                    checked={selectedIds.size === filteredOrders.length && filteredOrders.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(new Set(filteredOrders.map(o => o.id)));
                      } else {
                        setSelectedIds(new Set());
                      }
                    }}
                  />
                </ResizableHeader>
                <ResizableHeader column="number" width={columnWidths.number} sortable={false}>ORDER #</ResizableHeader>
                <ResizableHeader column="part_no" width={columnWidths.part_no}>Part No.</ResizableHeader>
                <ResizableHeader column="nrc_number" width={columnWidths.nrc_number}>NRC Number</ResizableHeader>
                <ResizableHeader column="ordered_by" width={columnWidths.ordered_by}>Ordered By</ResizableHeader>
                <ResizableHeader column="plane_registration" width={columnWidths.plane_registration}>Plane Reg.</ResizableHeader>
                <ResizableHeader column="zone" width={columnWidths.zone}>Zone</ResizableHeader>
                <ResizableHeader column="note" width={columnWidths.note}>Note</ResizableHeader>
                <ResizableHeader column="quantity" width={columnWidths.quantity}>Quantity</ResizableHeader>
                <ResizableHeader column="alt_pn" width={columnWidths.alt_pn}>Alt PN</ResizableHeader>
                <ResizableHeader column="stock_deb" width={columnWidths.stock_deb}>Stock Deb.</ResizableHeader>
                <ResizableHeader column="ordered_date" width={columnWidths.ordered_date}>Ordered Date</ResizableHeader>
                <ResizableHeader column="eta" width={columnWidths.eta}>ETA</ResizableHeader>
                <ResizableHeader column="status" width={columnWidths.status}>Status</ResizableHeader>
                <ResizableHeader column="mechanic_notes" width={columnWidths.mechanic_notes}>Mechanic Notes</ResizableHeader>
                <ResizableHeader column="ea_note" width={columnWidths.ea_note}>EA Note</ResizableHeader>
                <ResizableHeader column="inspector_note" width={columnWidths.inspector_note}>Inspector Note</ResizableHeader>
                <ResizableHeader column="qa_note" width={columnWidths.qa_note}>QA Note</ResizableHeader>
                <ResizableHeader column="supplier_info" width={columnWidths.supplier_info}>Supplier Info</ResizableHeader>
                <ResizableHeader column="tracking_no" width={columnWidths.tracking_no}>Tracking No</ResizableHeader>
                <ResizableHeader column="cost" width={columnWidths.cost}>Cost</ResizableHeader>
                <ResizableHeader column="priority" width={columnWidths.priority}>Priority</ResizableHeader>
                <ResizableHeader column="department" width={columnWidths.department}>Department</ResizableHeader>
                <ResizableHeader column="remarks" width={columnWidths.remarks}>Remarks</ResizableHeader>
              </tr>

              {/* Filter Row */}
              {showFiltersRow && (
                <tr style={{ background: '#fff3e0' }}>
                  <th style={{ padding: 4, border: '1px solid #ddd' }}></th>
                  <th style={{ padding: 4, border: '1px solid #ddd' }}></th>
                  <th style={{ padding: 4, border: '1px solid #ddd' }}></th>
                  {['part_no', 'nrc_number', 'ordered_by', 'plane_registration', 'zone', 'note', 'quantity', 'alt_pn', 'stock_deb', 'ordered_date', 'eta', 'status', 'mechanic_notes', 'ea_note', 'inspector_note', 'qa_note', 'supplier_info', 'tracking_no', 'cost', 'priority', 'department', 'remarks'].map(field => (
                    <th key={field} style={{ padding: 4, border: '1px solid #ddd', display: hiddenColumns.has(field) ? 'none' : undefined }}>
                      <input
                        type="text"
                        placeholder={`Filter...`}
                        value={columnFilters[field] || ''}
                        onChange={(e) => setColumnFilters(prev => ({ ...prev, [field]: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: 4,
                          border: '1px solid #ddd',
                          borderRadius: 4,
                          fontSize: 12,
                          outline: 'none'
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {displayRows.map((order, index) => {
                // Empty row (placeholder) - EDITABLE
                if (!order) {
                  const createNewOrder = async (field: string, value: string) => {
                    if (!value.trim()) return;

                    try {
                      // Get the next order number by finding the max order_no
                      const { data: allOrders } = await supabase
                        .from('orders')
                        .select('order_no');

                      let nextOrderNo = '1';
                      if (allOrders && allOrders.length > 0) {
                        const numericOrderNos = allOrders
                          .map(o => {
                            const num = parseInt(o.order_no);
                            return isNaN(num) ? 0 : num;
                          })
                          .filter(n => n > 0);

                        if (numericOrderNos.length > 0) {
                          const maxOrderNo = Math.max(...numericOrderNos);
                          nextOrderNo = String(maxOrderNo + 1);
                        }
                      }

                      const newOrder = {
                        order_no: nextOrderNo,
                        [field]: value.trim(),
                        status: 'PENDING',
                        ordered_date: new Date().toISOString().split('T')[0],
                      };

                      const { data, error } = await supabase
                        .from('orders')
                        .insert([newOrder])
                        .select();

                      if (error) throw error;

                      console.log('✅ New order created from empty row:', data);
                      loadOrders(); // Refresh list
                    } catch (error) {
                      console.error('Error creating order from empty row:', error);
                      alert('Error creating order');
                    }
                  };

                  return (
                    <tr
                      key={`empty-${index}`}
                      style={{
                        backgroundColor: '#fafafa',
                        borderBottom: '1px solid #ddd',
                      }}
                    >
                      <td style={{ padding: 10, border: '1px solid #ddd', width: columnWidths.checkbox }}></td>
                      <td
                        data-row-number="true"
                        style={{
                          padding: 10,
                          fontWeight: 700,
                          border: '1px solid #ddd',
                          width: columnWidths.number,
                          color: '#ccc',
                        }}
                      >
                        {index + 1}
                      </td>
                      <EmptyEditableCell width={columnWidths.part_no} field="part_no" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.nrc_number} field="nrc_number" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.ordered_by} field="ordered_by" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.plane_registration} field="plane_registration" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.zone} field="zone" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.note} field="note" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.quantity} field="quantity" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.alt_pn} field="alt_pn" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.stock_deb} field="stock_deb" onCreate={createNewOrder} />
                      <td style={{ padding: 10, border: '1px solid #ddd', width: columnWidths.ordered_date }}></td>
                      <EmptyEditableCell width={columnWidths.eta} field="eta" onCreate={createNewOrder} />
                      <td style={{ padding: 10, border: '1px solid #ddd', width: columnWidths.status }}></td>
                      <EmptyEditableCell width={columnWidths.mechanic_notes} field="mechanic_notes" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.ea_note} field="ea_note" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.inspector_note} field="inspector_note" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.qa_note} field="qa_note" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.supplier_info} field="supplier_info" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.tracking_no} field="tracking_no" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.cost} field="cost" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.priority} field="priority" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.department} field="department" onCreate={createNewOrder} />
                      <EmptyEditableCell width={columnWidths.remarks} field="remarks" onCreate={createNewOrder} />
                    </tr>
                  );
                }

                // Real order row
                const isSelected = selectedIds.has(order.id);
                const isRowSelected = selectedRowIndices.has(index);
                const bgColor = customStatusColors[order.status as string] || STATUS_COLORS[order.status as string] || '#ffffff';
                const cellKey = `${order.id}`;
                const isBeingEdited = presence.get(cellKey);

                return (
                  <tr
                    key={order.id}
                    style={{
                      backgroundColor: bgColor,
                      borderBottom: '1px solid #ddd',
                      outline: isRowSelected ? '3px solid #2196F3' : 'none',
                      outlineOffset: '-3px',
                    }}
                  >
                    <td style={{ padding: 10, border: '1px solid #ddd', width: columnWidths.checkbox }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(order.id)}
                      />
                    </td>
                    <td
                      data-row-number="true"
                      style={{
                        padding: 10,
                        fontWeight: 700,
                        border: '1px solid #ddd',
                        width: columnWidths.number,
                        cursor: 'pointer',
                        userSelect: 'none',
                        backgroundColor: isRowSelected ? '#E3F2FD' : 'transparent',
                        color: '#4169e1'
                      }}
                      onMouseDown={(e) => handleRowNumberMouseDown(index, e)}
                      onMouseEnter={() => handleRowNumberMouseEnter(index)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      #{order.order_no || order.id.slice(0, 8)}
                      {isBeingEdited && (
                        <span style={{ marginLeft: 5, fontSize: 10, color: '#ff9800' }} title={`Being edited by ${isBeingEdited.userEmail}`}>
                          👤
                        </span>
                      )}
                    </td>
                    <EditableCell order={order} field="part_no" width={columnWidths.part_no} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('part_no')} />
                    <EditableCell order={order} field="nrc_number" width={columnWidths.nrc_number} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('nrc_number')} />
                    <EditableCell order={order} field="ordered_by" width={columnWidths.ordered_by} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('ordered_by')} />
                    <EditableCell order={order} field="plane_registration" width={columnWidths.plane_registration} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('plane_registration')} />
                    <EditableCell order={order} field="zone" width={columnWidths.zone} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('zone')} />
                    <EditableCell order={order} field="note" width={columnWidths.note} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('note')} />
                    <EditableCell order={order} field="quantity" type="number" width={columnWidths.quantity} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('quantity')} />
                    <EditableCell order={order} field="alt_pn" width={columnWidths.alt_pn} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('alt_pn')} />
                    <EditableCell order={order} field="stock_deb" width={columnWidths.stock_deb} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('stock_deb')} />
                    <td style={{ padding: 10, border: '1px solid #ddd', width: columnWidths.ordered_date, fontWeight: 600 }}>
                      {order.ordered_date || '-'}
                    </td>
                    <EditableCell order={order} field="eta" type="date" width={columnWidths.eta} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('eta')} />
                    <td
                      style={{ padding: 10, border: '1px solid #ddd', width: columnWidths.status }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={order.status || 'PENDING'}
                        onChange={(e) => {
                          e.stopPropagation();
                          updateField(order.id, 'status', e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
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
                    <EditableCell order={order} field="mechanic_notes" width={columnWidths.mechanic_notes} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('mechanic_notes')} />
                    <EditableCell order={order} field="ea_note" width={columnWidths.ea_note} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('ea_note')} />
                    <EditableCell order={order} field="inspector_note" width={columnWidths.inspector_note} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('inspector_note')} />
                    <EditableCell order={order} field="qa_note" width={columnWidths.qa_note} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('qa_note')} />
                    <EditableCell order={order} field="supplier_info" width={columnWidths.supplier_info} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('supplier_info')} />
                    <EditableCell order={order} field="tracking_no" width={columnWidths.tracking_no} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('tracking_no')} />
                    <EditableCell order={order} field="cost" width={columnWidths.cost} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('cost')} />
                    <EditableCell order={order} field="priority" width={columnWidths.priority} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('priority')} />
                    <EditableCell order={order} field="department" width={columnWidths.department} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('department')} />
                    <EditableCell order={order} field="remarks" width={columnWidths.remarks} editing={editingCell} onClick={handleCellClick} onBlur={handleCellBlur} onUpdate={updateField} selectedCells={selectedCells} onCellMouseDown={handleCellMouseDown} onCellMouseEnter={handleCellMouseEnter} cellFormatting={cellFormatting} hidden={hiddenColumns.has('remarks')} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ marginTop: 16, fontSize: 14, opacity: 0.7 }}>
        Total: {orders.length} orders | Showing: {totalDisplayRows} rows (including {totalDisplayRows - orders.length} empty placeholders)
      </p>

      {/* Status Colors Modal */}
      {showStatusColorsModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div style={{
            background: 'white',
            padding: 30,
            borderRadius: 12,
            maxWidth: 600,
            width: '90%',
            maxHeight: '80vh',
            overflowY: 'auto',
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
          }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>🎨 Customize Status Colors</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {ALL_STATUSES.map(status => (
                <div key={status} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <label style={{ flex: 1, fontWeight: 600 }}>{status}</label>
                  <input
                    type="color"
                    value={customStatusColors[status] || STATUS_COLORS[status]}
                    onChange={(e) => setCustomStatusColors(prev => ({ ...prev, [status]: e.target.value }))}
                    style={{ width: 60, height: 40, cursor: 'pointer' }}
                  />
                  <button onClick={() => setCustomStatusColors(prev => ({ ...prev, [status]: STATUS_COLORS[status] }))} style={{ padding: '8px 12px', fontSize: 12 }}>
                    Reset
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
              <button onClick={() => {
                localStorage.setItem('customStatusColors', JSON.stringify(customStatusColors));
                alert('Status colors saved! ✅');
              }} style={{ flex: 1, padding: 12, background: '#4caf50', color: 'white', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                💾 Save Colors
              </button>
              <button onClick={() => setShowStatusColorsModal(false)} style={{ flex: 1, padding: 12, background: '#ddd', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                ❌ Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cell Colors Modal */}
      {showCellColorsModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div style={{
            background: 'white',
            padding: 30,
            borderRadius: 12,
            maxWidth: 500,
            width: '90%',
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
          }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>🖍️ Color Selected Cells</h2>
            <p style={{ marginBottom: 20 }}>Selected cells: {selectedCellsForColoring.size}</p>
            <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
              <label style={{ fontWeight: 600 }}>Background Color:</label>
              <input type="color" id="cellBgColor" defaultValue="#ffeb3b" style={{ width: 60, height: 40, cursor: 'pointer' }} />
            </div>
            <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
              <label style={{ fontWeight: 600 }}>Text Color:</label>
              <input type="color" id="cellTextColor" defaultValue="#000000" style={{ width: 60, height: 40, cursor: 'pointer' }} />
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => {
                const bgColor = (document.getElementById('cellBgColor') as HTMLInputElement).value;
                const textColor = (document.getElementById('cellTextColor') as HTMLInputElement).value;
                // Apply colors to selected cells (saved in localStorage)
                const cellColors = JSON.parse(localStorage.getItem('customCellColors') || '{}');
                selectedCellsForColoring.forEach(cellId => {
                  cellColors[cellId] = { bg: bgColor, text: textColor };
                });
                localStorage.setItem('customCellColors', JSON.stringify(cellColors));
                alert(`Applied colors to ${selectedCellsForColoring.size} cells! ✅`);
                setSelectedCellsForColoring(new Set());
                loadOrders();
              }} style={{ flex: 1, padding: 12, background: '#4caf50', color: 'white', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                ✅ Apply Colors
              </button>
              <button onClick={() => {
                // Clear all cell colors
                localStorage.removeItem('customCellColors');
                alert('All cell colors cleared! ✅');
                loadOrders();
              }} style={{ flex: 1, padding: 12, background: '#ff9800', color: 'white', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                🗑️ Clear All
              </button>
              <button onClick={() => setShowCellColorsModal(false)} style={{ flex: 1, padding: 12, background: '#ddd', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                ❌ Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backups Modal */}
      {showBackupsModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div style={{
            background: 'white',
            padding: 30,
            borderRadius: 12,
            maxWidth: 700,
            width: '90%',
            maxHeight: '80vh',
            overflowY: 'auto',
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
          }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>📦 Backup Manager</h2>
            <p style={{ marginBottom: 20, color: '#666' }}>
              This feature allows you to view and manage backup files created before deleting orders.
              Backup files are automatically downloaded to your computer when you delete all orders.
            </p>
            <div style={{ padding: 16, background: '#f5f5f5', borderRadius: 8, marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>📁 Backup File Location</h3>
              <p style={{ fontSize: 14 }}>Backup files are saved to your <strong>Downloads</strong> folder with the format:</p>
              <code style={{ background: 'white', padding: 8, display: 'block', marginTop: 8, borderRadius: 4 }}>
                orders-backup-YYYY-MM-DDTHH-MM-SS.json
              </code>
            </div>
            <div style={{ padding: 16, background: '#e3f2fd', borderRadius: 8, marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>ℹ️ How to Use Backups</h3>
              <ol style={{ paddingLeft: 20, fontSize: 14 }}>
                <li>Find the backup file in your Downloads folder</li>
                <li>Open it with a text editor or JSON viewer</li>
                <li>Review the deleted orders data</li>
                <li>If needed, you can manually re-import data using Excel Import</li>
              </ol>
            </div>
            <button onClick={() => setShowBackupsModal(false)} style={{ width: '100%', padding: 12, background: '#2196F3', color: 'white', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
              ✅ Got it!
            </button>
          </div>
        </div>
      )}

      {/* Delete All Modal */}
      {showDeleteModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div style={{
            background: 'white',
            padding: 30,
            borderRadius: 12,
            maxWidth: 500,
            width: '90%',
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
          }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20, color: '#f44336' }}>
              ⚠️ Delete All Orders
            </h2>
            <p style={{ fontSize: 14, marginBottom: 20, color: '#666' }}>
              This action will permanently delete <strong>ALL {orders.length} orders</strong> from the database. This cannot be undone!
            </p>
            <p style={{ fontSize: 14, marginBottom: 20, color: '#333', fontWeight: 600 }}>
              Please enter the security code to confirm:
            </p>
            <input
              type="text"
              value={deleteCode}
              onChange={(e) => setDeleteCode(e.target.value)}
              placeholder="Enter security code"
              autoFocus
              style={{
                width: '100%',
                padding: 12,
                border: '2px solid #ddd',
                borderRadius: 8,
                fontSize: 14,
                marginBottom: 20,
                outline: 'none',
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleDeleteAll();
                } else if (e.key === 'Escape') {
                  setShowDeleteModal(false);
                  setDeleteCode('');
                }
              }}
            />
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                onClick={handleDeleteAll}
                style={{
                  flex: 1,
                  padding: 12,
                  background: '#f44336',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🗑️ Delete All
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteCode('');
                }}
                style={{
                  flex: 1,
                  padding: 12,
                  background: 'white',
                  color: '#333',
                  border: '2px solid #ddd',
                  borderRadius: 8,
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ❌ Cancel
              </button>
            </div>
            <p style={{ fontSize: 12, marginTop: 16, color: '#999', textAlign: 'center' }}>
              Hint: The security code is "DELETE2024"
            </p>
          </div>
        </div>
      )}

      {/* View Management Modal */}
      {showViewManagementModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'white',
            padding: 30,
            borderRadius: 12,
            maxWidth: 600,
            width: '90%',
            maxHeight: '80vh',
            overflow: 'auto'
          }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 20 }}>View Management</h2>

            {/* Save Current View */}
            <div style={{ marginBottom: 30, padding: 20, background: '#e3f2fd', borderRadius: 8 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>Save Current View</h3>
              <p style={{ fontSize: 14, marginBottom: 12, color: '#666' }}>
                Save your current filters, sorting, column widths, and hidden columns
              </p>
              <input
                type="text"
                id="viewName"
                placeholder="Enter view name..."
                style={{
                  width: '100%',
                  padding: 10,
                  border: '1px solid #ddd',
                  borderRadius: 6,
                  marginBottom: 12
                }}
              />
              <button onClick={() => {
                const input = document.getElementById('viewName') as HTMLInputElement;
                const viewName = input?.value;
                if (!viewName) {
                  alert('Please enter a view name! ⚠️');
                  return;
                }

                const newView = {
                  filters: columnFilters,
                  sorts: sortColumns,
                  hiddenColumns: Array.from(hiddenColumns),
                  columnWidths: columnWidths
                };

                const updatedViews = { ...savedViews, [viewName]: newView };
                setSavedViews(updatedViews);
                localStorage.setItem('savedViews', JSON.stringify(updatedViews));
                alert(`✅ View "${viewName}" saved!`);
                if (input) input.value = '';
              }} style={{
                padding: 10,
                background: '#4caf50',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                fontWeight: 700,
                cursor: 'pointer'
              }}>
                💾 Save View
              </button>
            </div>

            {/* Load Saved Views */}
            <div style={{ marginBottom: 30, padding: 20, background: '#fff3e0', borderRadius: 8 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>Saved Views</h3>
              {Object.keys(savedViews).length === 0 ? (
                <p style={{ fontSize: 14, color: '#999' }}>No saved views yet</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {Object.entries(savedViews).map(([name, view]) => (
                    <div key={name} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button onClick={() => {
                        setColumnFilters(view.filters);
                        setSortColumns(view.sorts);
                        setHiddenColumns(new Set(view.hiddenColumns));
                        setColumnWidths(view.columnWidths);
                        alert(`✅ Loaded view "${name}"!`);
                      }} style={{
                        flex: 1,
                        padding: 8,
                        background: '#2196F3',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontWeight: 600
                      }}>
                        {name}
                      </button>
                      <button onClick={() => {
                        if (confirm(`Delete view "${name}"?`)) {
                          const updatedViews = { ...savedViews };
                          delete updatedViews[name];
                          setSavedViews(updatedViews);
                          localStorage.setItem('savedViews', JSON.stringify(updatedViews));
                          alert('✅ View deleted!');
                        }
                      }} style={{
                        padding: 8,
                        background: '#f44336',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer'
                      }}>
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hide/Show Columns */}
            <div style={{ marginBottom: 30, padding: 20, background: '#f3e5f5', borderRadius: 8 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>Show/Hide Columns</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                {['part_no', 'nrc_number', 'ordered_by', 'plane_registration', 'zone', 'note', 'quantity', 'alt_pn', 'stock_deb', 'ordered_date', 'eta', 'status', 'mechanic_notes', 'ea_note', 'inspector_note', 'qa_note', 'supplier_info', 'tracking_no', 'cost', 'priority', 'department', 'remarks'].map(col => (
                  <label key={col} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={!hiddenColumns.has(col)}
                      onChange={(e) => {
                        const newHidden = new Set(hiddenColumns);
                        if (e.target.checked) {
                          newHidden.delete(col);
                        } else {
                          newHidden.add(col);
                        }
                        setHiddenColumns(newHidden);
                      }}
                    />
                    {col.replace(/_/g, ' ')}
                  </label>
                ))}
              </div>
            </div>

            {/* Close Button */}
            <button onClick={() => setShowViewManagementModal(false)} style={{
              width: '100%',
              padding: 12,
              background: '#607d8b',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              fontWeight: 700,
              cursor: 'pointer'
            }}>
              Close
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

// Editable Cell with Excel-like selection and formatting
function EditableCell({
  order,
  field,
  type = 'text',
  width,
  editing,
  onClick,
  onBlur,
  onUpdate,
  selectedCells,
  onCellMouseDown,
  onCellMouseEnter,
  cellFormatting,
  hidden = false
}: {
  order: Order;
  field: string;
  type?: 'text' | 'date' | 'number';
  width: number;
  editing: {orderId: string, field: string} | null;
  onClick: (orderId: string, field: string) => void;
  onBlur: (orderId: string) => void;
  onUpdate: (orderId: string, field: string, value: any) => void;
  selectedCells?: Set<string>;
  onCellMouseDown?: (cellId: string, e: React.MouseEvent) => void;
  onCellMouseEnter?: (cellId: string) => void;
  cellFormatting?: Record<string, {fontSize?: number, fontWeight?: string, fontStyle?: string, textDecoration?: string, color?: string, backgroundColor?: string}>;
  hidden?: boolean;
}) {
  const isEditing = editing?.orderId === order.id && editing?.field === field;
  const value = (order as any)[field] || '';
  const cellId = `${order.id}___${field}`;
  const isSelected = selectedCells?.has(cellId);
  const formatting = cellFormatting?.[cellId] || {};

  if (isEditing) {
    return (
      <td style={{ padding: 10, border: '1px solid #ddd', width, display: hidden ? 'none' : undefined }}>
        <input
          type={type}
          defaultValue={value}
          autoFocus
          onBlur={(e) => {
            const newValue = e.target.value.trim() === '' ? null : e.target.value;
            onUpdate(order.id, field, newValue);
            onBlur(order.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const newValue = e.currentTarget.value.trim() === '' ? null : e.currentTarget.value;
              onUpdate(order.id, field, newValue);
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
      style={{
        padding: 10,
        cursor: 'pointer',
        border: '1px solid #ddd',
        width,
        userSelect: 'none',
        backgroundColor: isSelected ? '#E3F2FD' : (formatting.backgroundColor || 'transparent'),
        outline: isSelected ? '2px solid #2196F3' : 'none',
        outlineOffset: '-2px',
        fontSize: formatting.fontSize || 14,
        fontWeight: formatting.fontWeight || 'normal',
        fontStyle: formatting.fontStyle || 'normal',
        display: hidden ? 'none' : undefined,
        textDecoration: formatting.textDecoration || 'none',
        color: formatting.color || '#000'
      }}
      onDoubleClick={() => onClick(order.id, field)}
      onMouseDown={(e) => onCellMouseDown?.(cellId, e)}
      onMouseEnter={() => onCellMouseEnter?.(cellId)}
      title="Double-click to edit | Click and drag to select"
    >
      {value || '-'}
    </td>
  );
}

// Empty Editable Cell - for creating new orders from empty rows
function EmptyEditableCell({
  width,
  field,
  onCreate
}: {
  width: number;
  field: string;
  onCreate: (field: string, value: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState('');

  const handleBlur = () => {
    setIsEditing(false);
    if (value.trim()) {
      onCreate(field, value);
      setValue(''); // Reset after creating
    }
  };

  if (isEditing) {
    return (
      <td style={{ padding: 10, border: '1px solid #ddd', width }}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleBlur();
            } else if (e.key === 'Escape') {
              setValue('');
              setIsEditing(false);
            }
          }}
          autoFocus
          placeholder="Type here..."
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
      style={{
        padding: 10,
        border: '1px solid #ddd',
        width,
        cursor: 'text',
        backgroundColor: '#fafafa'
      }}
      onDoubleClick={() => setIsEditing(true)}
      title="Double-click to add new order"
    >
      <span style={{ color: '#ccc' }}>-</span>
    </td>
  );
}
