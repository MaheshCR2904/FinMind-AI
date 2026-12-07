import React, { useRef, useState } from 'react';
import { FileSpreadsheet, FileText, UploadCloud } from 'lucide-react';

export default function DocumentUpload({ onFileSelected, uploading }) {
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (!file) return;
    onFileSelected(file);
  };

  const triggerSampleCsv = () => {
    const csvSample = [
      'Date,Title,Category,Type,Amount',
      '2026-12-08,Swiggy Lunch Order,Food,expense,380',
      '2026-12-08,Namma Metro Smart Card,Travel,expense,450',
      '2026-12-06,Winter Apparel & Footwear,Shopping,expense,3200',
      '2026-12-09,Jio Fiber Broadband Bill,Bills,expense,899',
      '2026-12-10,Consulting Micro-Project,Other,income,3500',
    ].join('\n');
    const sampleFile = new File([csvSample], 'Bank_Export_Dec2026.csv', { type: 'text/csv' });
    onFileSelected(sampleFile);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
        dragActive
          ? 'border-[#167D5A] bg-[#E4F4EB]/50 dark:bg-emerald-950/30'
          : 'border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.csv,text/csv,application/pdf"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <div className="h-12 w-12 rounded-2xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
        <UploadCloud className="w-6 h-6" />
      </div>

      <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
        {uploading ? 'Analyzing document with FinMind AI...' : 'Drop your bank statement here'}
      </h3>
      <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 max-w-md mx-auto">
        Supports PDF bank statements and CSV exports. FinMind AI extracts line items, classifies
        categories, and flags duplicates before import.
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          Browse PDF / CSV
        </button>

        <button
          type="button"
          disabled={uploading}
          onClick={triggerSampleCsv}
          className="px-4 py-2 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Test With Sample CSV
        </button>
      </div>
    </div>
  );
}
