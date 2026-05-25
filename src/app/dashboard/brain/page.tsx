'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Upload, FileText, Trash2, CheckCircle, Clock, AlertCircle, Plus } from 'lucide-react'
import { useAuth } from '@/components/providers'
import { supabase } from '@/lib/supabase'
import { useBrainStore, type StoredDocument } from '@/stores/brainStore'

export default function BrainPage() {
  const { user } = useAuth()
  const { documents, setDocuments, addDocument, removeDocument, updateDocumentStatus, isUploading, setIsUploading } = useBrainStore()
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    if (!user) return
    supabase
      .from('documents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setDocuments(data as StoredDocument[])
      })
  }, [user, setDocuments])

  async function handleFile(file: File) {
    if (!user) return
    setIsUploading(true)
    const tempId = crypto.randomUUID()

    const optimistic: StoredDocument = {
      id: tempId,
      user_id: user.id,
      title: file.name,
      type: file.name.endsWith('.pdf') ? 'deck' : 'notes',
      storage_path: null,
      status: 'processing',
      created_at: new Date().toISOString(),
    }
    addDocument(optimistic)

    const path = `${user.id}/${tempId}-${file.name}`
    const { error: uploadError } = await supabase.storage
      .from('documents')
      .upload(path, file)

    if (uploadError) {
      removeDocument(tempId)
      setIsUploading(false)
      return
    }

    const { error: dbError } = await supabase
      .from('documents')
      .insert({
        id: tempId,
        user_id: user.id,
        title: file.name,
        type: file.name.endsWith('.pdf') ? 'deck' : file.name.endsWith('.csv') ? 'metrics' : 'notes',
        storage_path: path,
        status: 'processing',
      })
      .select()
      .single()

    if (dbError) {
      removeDocument(tempId)
      setIsUploading(false)
      return
    }

    const text = await extractText(file)
    const processed = await processDocument(tempId, text)
    updateDocumentStatus(tempId, processed ? 'ready' : 'error')
    setIsUploading(false)
  }

  async function extractText(file: File): Promise<string> {
    if (file.type === 'text/plain') return await file.text()
    if (file.type === 'application/pdf') {
      const { extractTextFromPDF } = await import('@/lib/pdf')
      return await extractTextFromPDF(file)
    }
    return await file.text()
  }

  async function processDocument(docId: string, text: string) {
    const savedConfig = localStorage.getItem('liss-llm-config')
    const session = await supabase.auth.getSession()
    let apiKey = ''
    if (savedConfig) {
      try {
        apiKey = JSON.parse(savedConfig).apiKey || ''
      } catch {}
    }

    const res = await fetch('/api/brain', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        ...(session.data.session?.access_token
          ? { Authorization: `Bearer ${session.data.session.access_token}` }
          : {}),
      },
      body: JSON.stringify({ action: 'process', documentId: docId, text }),
    })
    return res.ok
  }

  async function handleDelete(doc: StoredDocument) {
    removeDocument(doc.id)
    if (doc.storage_path) {
      await supabase.storage.from('documents').remove([doc.storage_path])
    }
    await supabase.from('documents').delete().eq('id', doc.id)
    await supabase.from('document_chunks').delete().eq('document_id', doc.id)
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(true)
  }

  function handleDragLeave() {
    setDragOver(false)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  const statusIcon = (status: string) => {
    switch (status) {
      case 'ready': return <CheckCircle className="w-4 h-4 text-green-400" />
      case 'processing': return <Clock className="w-4 h-4 text-gold animate-spin" />
      case 'error': return <AlertCircle className="w-4 h-4 text-destructive" />
      default: return <FileText className="w-4 h-4 text-muted-foreground" />
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Founder Brain</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Upload your pitch deck, metrics, notes, and market research. Liss learns everything about your startup.
        </p>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`glass-card rounded-2xl p-8 text-center border-2 border-dashed transition ${
          dragOver ? 'border-gold bg-gold/5' : 'border-border hover:border-gold/30'
        }`}
      >
        <div className="w-14 h-14 rounded-2xl bg-gold/10 flex items-center justify-center mx-auto mb-4">
          <Upload className="w-6 h-6 text-gold" />
        </div>
        <h3 className="font-semibold mb-1">
          {isUploading ? 'Processing...' : 'Drop your file here'}
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
          PDF decks, CSV metrics, text notes, market research
        </p>
        <label className="inline-flex items-center gap-2 bg-gold text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:bg-gold-dark transition cursor-pointer text-sm gold-glow">
          <Plus className="w-4 h-4" />
          Choose File
          <input
            type="file"
            className="hidden"
            accept=".pdf,.csv,.txt,.md"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleFile(file)
              e.target.value = ''
            }}
          />
        </label>
      </div>

      {documents.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <FileText className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No documents yet. Upload your pitch deck to get started.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {documents.map((doc, i) => (
            <motion.div
              key={doc.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-4 flex items-center justify-between group"
            >
              <div className="flex items-center gap-3 min-w-0">
                {statusIcon(doc.status)}
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{doc.title}</p>
                  <p className="text-xs text-muted-foreground/60">
                    {doc.type} &middot; {new Date(doc.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleDelete(doc)}
                className="text-muted-foreground/40 hover:text-destructive transition opacity-0 group-hover:opacity-100 p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
