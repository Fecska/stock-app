'use client';

import React from 'react';

interface PaginationProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.ceil(totalItems / pageSize);
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  const buttonStyle: React.CSSProperties = {
    padding: '8px 12px',
    border: '1px solid #ddd',
    borderRadius: 6,
    background: 'white',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 14,
  };

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderTop: '1px solid #ddd',
        background: '#f8f9fa',
      }}
    >
      <div style={{ fontSize: 14, opacity: 0.8 }}>
        {totalItems} rendelésből {startItem}-{endItem} található
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          style={{
            ...buttonStyle,
            opacity: currentPage === 1 ? 0.5 : 1,
            cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
          }}
        >
          Első
        </button>

        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          style={{
            ...buttonStyle,
            opacity: currentPage === 1 ? 0.5 : 1,
            cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
          }}
        >
          Előző
        </button>

        <span style={{ padding: '8px 12px', fontWeight: 700, fontSize: 14 }}>
          {currentPage} / {totalPages || 1}
        </span>

        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages || totalPages === 0}
          style={{
            ...buttonStyle,
            opacity: currentPage === totalPages || totalPages === 0 ? 0.5 : 1,
            cursor: currentPage === totalPages || totalPages === 0 ? 'not-allowed' : 'pointer',
          }}
        >
          Következő
        </button>

        <button
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages || totalPages === 0}
          style={{
            ...buttonStyle,
            opacity: currentPage === totalPages || totalPages === 0 ? 0.5 : 1,
            cursor: currentPage === totalPages || totalPages === 0 ? 'not-allowed' : 'pointer',
          }}
        >
          Utolsó
        </button>
      </div>
    </div>
  );
}
