'use client';

import React, { useState } from 'react';
import { OrderStatus, SettingsValue } from '@/app/types/database';

interface OrdersToolbarProps {
  onSearch: (query: string) => void;
  onDateRangeChange: (start: string | null, end: string | null) => void;
  onStatusFilterChange: (status: OrderStatus | 'ALL') => void;
  onPrint: () => void;
  settings: SettingsValue;
  onSettingsChange: (settings: SettingsValue) => void;
  onSaveSettings: () => Promise<void>;
  onLoadSettings: () => Promise<void>;
  onResetSettings: () => void;
  onApplyColors: () => void;
}

export function OrdersToolbar({
  onSearch,
  onDateRangeChange,
  onStatusFilterChange,
  onPrint,
  settings,
  onSettingsChange,
  onSaveSettings,
  onLoadSettings,
  onResetSettings,
  onApplyColors,
}: OrdersToolbarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');

  const handleSearch = (value: string) => {
    setSearchQuery(value);
    onSearch(value);
  };

  const handleDateChange = (start: string, end: string) => {
    setDateStart(start);
    setDateEnd(end);
    onDateRangeChange(start || null, end || null);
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
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 12,
        padding: 16,
        background: '#f8f9fa',
        borderRadius: 12,
        marginBottom: 16,
        alignItems: 'center',
      }}
    >
      {/* Search Box */}
      <input
        type="text"
        placeholder="Keresés..."
        value={searchQuery}
        onChange={(e) => handleSearch(e.target.value)}
        style={{
          padding: 10,
          border: '1px solid #ddd',
          borderRadius: 8,
          outline: 'none',
          flex: '1 1 200px',
          minWidth: 200,
          fontSize: 14,
        }}
      />

      {/* Date Range Filter */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Dátum:</span>
        <input
          type="date"
          value={dateStart}
          onChange={(e) => handleDateChange(e.target.value, dateEnd)}
          style={{
            padding: 10,
            border: '1px solid #ddd',
            borderRadius: 8,
            outline: 'none',
            fontSize: 14,
          }}
        />
        <span style={{ fontSize: 14 }}>-</span>
        <input
          type="date"
          value={dateEnd}
          onChange={(e) => handleDateChange(dateStart, e.target.value)}
          style={{
            padding: 10,
            border: '1px solid #ddd',
            borderRadius: 8,
            outline: 'none',
            fontSize: 14,
          }}
        />
      </div>

      {/* Status Filter */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Státusz:</span>
        <select
          value={settings.statusFilter || 'ALL'}
          onChange={(e) => onStatusFilterChange(e.target.value as OrderStatus | 'ALL')}
          style={{
            padding: 10,
            border: '1px solid #ddd',
            borderRadius: 8,
            fontWeight: 700,
            cursor: 'pointer',
            fontSize: 14,
          }}
        >
          <option value="ALL">Összes</option>
          <option value="Stock Deb">Stock Deb</option>
          <option value="Stock Other Branch">Stock Other Branch</option>
          <option value="In Order">In Order</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="READY_TO_PICKUP">Ready to Pick Up</option>
          <option value="PENDING">Pending</option>
        </select>
      </div>

      {/* Font Size Controls */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '4px 8px',
          border: '1px solid #ddd',
          borderRadius: 8,
          background: 'white',
        }}
      >
        <span style={{ fontSize: 12, alignSelf: 'center', marginRight: 4, fontWeight: 600 }}>
          Font Size
        </span>
        <button
          onClick={() => onSettingsChange({ ...settings, fontSize: 'small' })}
          style={{
            padding: '6px 12px',
            borderRadius: 6,
            border: '1px solid #ddd',
            background: settings.fontSize === 'small' ? '#ff6b6b' : 'white',
            color: settings.fontSize === 'small' ? 'white' : 'black',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          ▼
        </button>
        <button
          onClick={() => onSettingsChange({ ...settings, fontSize: 'medium' })}
          style={{
            padding: '6px 12px',
            borderRadius: 6,
            border: '1px solid #ddd',
            background: settings.fontSize === 'medium' ? '#ff6b6b' : 'white',
            color: settings.fontSize === 'medium' ? 'white' : 'black',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          ■
        </button>
        <button
          onClick={() => onSettingsChange({ ...settings, fontSize: 'large' })}
          style={{
            padding: '6px 12px',
            borderRadius: 6,
            border: '1px solid #ddd',
            background: settings.fontSize === 'large' ? '#ff6b6b' : 'white',
            color: settings.fontSize === 'large' ? 'white' : 'black',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          ▲
        </button>
      </div>

      {/* Font Color Selector */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>Font Color:</span>
        <input
          type="color"
          value={settings.fontColor || '#000000'}
          onChange={(e) => onSettingsChange({ ...settings, fontColor: e.target.value })}
          style={{ width: 40, height: 40, cursor: 'pointer', borderRadius: 6, border: '1px solid #ddd' }}
        />
      </div>

      {/* Row Color Selector */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>Row Color:</span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ffcccb' })}
            style={{ width: 30, height: 30, background: '#ffcccb', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ffebcc' })}
            style={{ width: 30, height: 30, background: '#ffebcc', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ffffcc' })}
            style={{ width: 30, height: 30, background: '#ffffcc', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ccffcc' })}
            style={{ width: 30, height: 30, background: '#ccffcc', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ccccff' })}
            style={{ width: 30, height: 30, background: '#ccccff', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ffccff' })}
            style={{ width: 30, height: 30, background: '#ffccff', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            onClick={() => onSettingsChange({ ...settings, rowColor: '#ccffff' })}
            style={{ width: 30, height: 30, background: '#ccffff', border: '1px solid #ddd', borderRadius: 4, cursor: 'pointer' }}
          />
          <button
            style={{
              width: 30,
              height: 30,
              border: '1px solid #ddd',
              borderRadius: 4,
              cursor: 'pointer',
              background: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
            }}
          >
            🔄
          </button>
        </div>
      </div>

      {/* Apply Colors Button */}
      <button
        onClick={onApplyColors}
        style={{
          ...buttonStyle,
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>🎨</span> Apply Colors
      </button>

      {/* Save Settings Button */}
      <button
        onClick={onSaveSettings}
        style={{
          ...buttonStyle,
          background: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>💾</span> Save Settings
      </button>

      {/* Load Settings Button */}
      <button
        onClick={onLoadSettings}
        style={{
          ...buttonStyle,
          background: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>⚙️</span> Load Settings
      </button>

      {/* Reset Settings Button */}
      <button
        onClick={onResetSettings}
        style={{
          ...buttonStyle,
          background: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>🔄</span> Reset séttings
      </button>

      {/* Menu Button */}
      <button
        style={{
          ...buttonStyle,
          background: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>☰</span>
      </button>

      {/* Print Button */}
      <button
        onClick={onPrint}
        style={{
          ...buttonStyle,
          background: '#ffd700',
          color: 'black',
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span>🖨️</span> Nyomtatás
      </button>
    </div>
  );
}
