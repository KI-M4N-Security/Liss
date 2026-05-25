import { create } from 'zustand'

export interface StoredDocument {
  id: string
  user_id: string
  title: string
  type: string
  storage_path: string | null
  status: string
  created_at: string
}

interface BrainState {
  documents: StoredDocument[]
  isUploading: boolean
  uploadProgress: number
  setDocuments: (docs: StoredDocument[]) => void
  addDocument: (doc: StoredDocument) => void
  removeDocument: (id: string) => void
  updateDocumentStatus: (id: string, status: string) => void
  setIsUploading: (uploading: boolean) => void
  setUploadProgress: (progress: number) => void
}

export const useBrainStore = create<BrainState>((set) => ({
  documents: [],
  isUploading: false,
  uploadProgress: 0,
  setDocuments: (docs) => set({ documents: docs }),
  addDocument: (doc) =>
    set((state) => ({ documents: [...state.documents, doc] })),
  removeDocument: (id) =>
    set((state) => ({
      documents: state.documents.filter((d) => d.id !== id),
    })),
  updateDocumentStatus: (id, status) =>
    set((state) => ({
      documents: state.documents.map((d) =>
        d.id === id ? { ...d, status } : d
      ),
    })),
  setIsUploading: (uploading) => set({ isUploading: uploading }),
  setUploadProgress: (progress) => set({ uploadProgress: progress }),
}))
