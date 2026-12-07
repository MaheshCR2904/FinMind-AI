import React, { useState } from 'react';
import { FileCheck2, FileText } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { documentService } from '../../services/documentService';
import DocumentUpload from '../../components/documents/DocumentUpload';
import DocumentPreview from '../../components/documents/DocumentPreview';

export default function DocumentsPage() {
  const { documents, setDocuments, transactions, addTransactionsBulk } = useApp();
  const [selectedDocId, setSelectedDocId] = useState(documents[0]?.id || null);
  const [uploading, setUploading] = useState(false);
  const [importedSuccess, setImportedSuccess] = useState('');

  const activeDoc = documents.find((d) => d.id === selectedDocId) || documents[0];

  const handleFileSelected = async (file) => {
    setUploading(true);
    setImportedSuccess('');
    try {
      const parsed = await documentService.analyzeUploadedFile(file, transactions);
      setDocuments((prev) => [parsed, ...prev]);
      setSelectedDocId(parsed.id);
    } finally {
      setUploading(false);
    }
  };

  const handleToggleRow = (rowId) => {
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === activeDoc.id
          ? {
              ...doc,
              extractedTransactions: doc.extractedTransactions.map((r) =>
                r.id === rowId ? { ...r, selected: !r.selected } : r
              ),
            }
          : doc
      )
    );
  };

  const handleChangeCategory = (rowId, newCategory) => {
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === activeDoc.id
          ? {
              ...doc,
              extractedTransactions: doc.extractedTransactions.map((r) =>
                r.id === rowId ? { ...r, category: newCategory } : r
              ),
            }
          : doc
      )
    );
  };

  const handleImportSelected = async () => {
    if (!activeDoc) return;
    const toImport = activeDoc.extractedTransactions
      .filter((r) => r.selected)
      .map((r) => ({
        date: r.date,
        title: r.title,
        category: r.category,
        type: r.type,
        amount: r.amount,
        paymentMethod: 'Statement Import',
        notes: `Imported from ${activeDoc.fileName}`,
      }));

    if (toImport.length === 0) return;
    await addTransactionsBulk(toImport);
    setDocuments((prev) =>
      prev.map((d) => (d.id === activeDoc.id ? { ...d, status: 'Imported' } : d))
    );
    setImportedSuccess(
      `Imported ${toImport.length} verified transaction(s) into your ledger.`
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
          Document Intelligence
        </h2>
        <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
          Upload PDF or CSV bank statements for automated extraction, categorization, and duplicate review.
        </p>
      </div>

      <DocumentUpload onFileSelected={handleFileSelected} uploading={uploading} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Document List */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-3 h-fit">
          <h3 className="font-display font-bold text-sm text-[#172B25] dark:text-white">
            Uploaded Documents ({documents.length})
          </h3>
          <div className="space-y-2">
            {documents.map((doc) => {
              const active = doc.id === activeDoc?.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setSelectedDocId(doc.id);
                    setImportedSuccess('');
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#E4F4EB]/70 dark:bg-emerald-950/50 border-[#167D5A]/40'
                      : 'bg-[#F7F9FC]/60 dark:bg-slate-800/40 border-[#E5EAE7] dark:border-slate-800 hover:border-[#167D5A]/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#167D5A] shrink-0" />
                      <span className="text-xs font-semibold text-[#172B25] dark:text-slate-100 truncate">
                        {doc.fileName}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#167D5A] shrink-0">
                      <FileCheck2 className="w-3 h-3" />
                      {doc.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    {doc.fileType} · {doc.fileSize} · {doc.extractedTransactions.length} rows
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* File Preview & Extracted Table */}
        <div className="lg:col-span-8">
          <DocumentPreview
            documentItem={activeDoc}
            onToggleRow={handleToggleRow}
            onChangeCategory={handleChangeCategory}
            onImportSelected={handleImportSelected}
            importedSuccess={importedSuccess}
          />
        </div>
      </div>
    </div>
  );
}
