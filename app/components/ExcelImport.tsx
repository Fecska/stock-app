'use client';

import React, { useState } from 'react';
import { supabase } from '@/app/lib/supabaseClient';
import { ExcelImportRow } from '@/app/types/database';

interface ExcelImportProps {
  onImportComplete: () => void;
}

export function ExcelImport({ onImportComplete }: ExcelImportProps) {
  const [pastedData, setPastedData] = useState('');
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<string[]>([]);

  const parseExcelData = (data: string): ExcelImportRow[] => {
    const lines = data.trim().split('\n');
    const rows: ExcelImportRow[] = [];

    for (const line of lines) {
      const cells = line.split('\t'); // Excel paste uses tabs
      if (cells.length >= 2) {
        const partNumber = cells[0]?.trim() || '';
        const quantity = parseInt(cells[1]?.trim() || '0', 10);
        const description = cells[2]?.trim() || undefined;

        if (partNumber && !isNaN(quantity)) {
          rows.push({
            partNumber,
            quantity,
            description,
          });
        }
      }
    }

    return rows;
  };

  const handleImport = async () => {
    if (!pastedData.trim()) {
      alert('Kérlek, illessz be adatokat az Excelből!');
      return;
    }

    setProcessing(true);
    setResults([]);
    const importResults: string[] = [];

    try {
      const rows = parseExcelData(pastedData);

      if (rows.length === 0) {
        importResults.push('❌ Nem találtam érvényes adatokat. Bizonyosodj meg róla, hogy tab-bal elválasztott formátumot használsz.');
        setResults(importResults);
        setProcessing(false);
        return;
      }

      for (const row of rows) {
        if (!row.partNumber) continue;

        // Check if product exists
        const { data: products } = await supabase
          .from('products')
          .select('id, sku, name, stock_qty')
          .or(`sku.eq.${row.partNumber},name.ilike.%${row.partNumber}%`)
          .limit(1);

        if (products && products.length > 0) {
          const product = products[0];

          // Check stock availability
          if (product.stock_qty >= row.quantity) {
            importResults.push(
              `✅ ${row.partNumber}: Elérhető (${product.stock_qty} db raktáron)`
            );
          } else {
            importResults.push(
              `⚠️ ${row.partNumber}: Nincs elég készlet (szükséges: ${row.quantity}, van: ${product.stock_qty})`
            );
          }
        } else {
          importResults.push(`❌ ${row.partNumber}: Termék nem található`);
        }
      }

      setResults(importResults);
      onImportComplete();
    } catch (error) {
      console.error('Import error:', error);
      importResults.push('❌ Hiba történt az import feldolgozása során');
      setResults(importResults);
    }

    setProcessing(false);
  };

  return (
    <div
      style={{
        padding: 16,
        border: '1px solid #ddd',
        borderRadius: 12,
        background: 'white',
        marginBottom: 16,
      }}
    >
      <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12, margin: 0 }}>
        Excel Import - Készlet Ellenőrzés
      </h3>
      <p style={{ fontSize: 14, opacity: 0.8, marginBottom: 12, marginTop: 8 }}>
        Illessz be adatokat az Excelből (Alkatrész Szám + Mennyiség oszlopok)
      </p>

      <textarea
        value={pastedData}
        onChange={(e) => setPastedData(e.target.value)}
        placeholder={'Alkatrész Szám\tMennyiség\nPN1234\t5\nPN5678\t3'}
        style={{
          width: '100%',
          height: 120,
          padding: 10,
          border: '1px solid #ddd',
          borderRadius: 8,
          fontFamily: 'monospace',
          fontSize: 13,
          outline: 'none',
          resize: 'vertical',
        }}
      />

      <button
        onClick={handleImport}
        disabled={processing || !pastedData.trim()}
        style={{
          marginTop: 12,
          padding: '10px 20px',
          border: 'none',
          borderRadius: 8,
          background: processing || !pastedData.trim() ? '#ccc' : '#4169e1',
          color: 'white',
          fontWeight: 700,
          cursor: processing || !pastedData.trim() ? 'not-allowed' : 'pointer',
          fontSize: 14,
        }}
      >
        {processing ? 'Feldolgozás...' : 'Készlet Ellenőrzés'}
      </button>

      {results.length > 0 && (
        <div
          style={{
            marginTop: 16,
            padding: 12,
            background: '#f8f9fa',
            borderRadius: 8,
            maxHeight: 300,
            overflowY: 'auto',
          }}
        >
          <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, marginTop: 0 }}>
            Eredmények:
          </h4>
          {results.map((result, idx) => (
            <div key={idx} style={{ fontSize: 13, marginBottom: 4, fontFamily: 'monospace' }}>
              {result}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
