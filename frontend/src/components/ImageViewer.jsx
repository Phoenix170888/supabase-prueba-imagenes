import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { 
  ChevronLeft, ChevronRight, Copy, Check, Trash2, Maximize2, 
  ExternalLink, Calendar, HardDrive, Loader, Image as ImageIcon
} from 'lucide-react';

export default function ImageViewer({ refreshTrigger }) {
  const [images, setImages] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);

  const ITEMS_PER_PAGE = 10;

  useEffect(() => {
    fetchImages();
  }, [page, refreshTrigger]);

  const fetchImages = async () => {
    setLoading(true);
    try {
      const from = (page - 1) * ITEMS_PER_PAGE;
      const to = page * ITEMS_PER_PAGE - 1;

      const { data, count, error } = await supabase
        .from('image_records')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      setImages(data || []);
      setTotalCount(count || 0);
    } catch (err) {
      console.error('Error fetching images:', err);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE) || 1;

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPage(newPage);
    }
  };

  const handleCopyLink = (id, url) => {
    navigator.clipboard.writeText(url)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
      })
      .catch(err => console.error('Error copying link:', err));
  };

  const handleDeleteImage = async (image) => {
    if (!window.confirm('¿Estás seguro de que deseas eliminar esta imagen de forma permanente?')) {
      return;
    }

    setDeletingId(image.id);
    try {
      // 1. Delete from Supabase Storage
      const { error: storageError } = await supabase.storage
        .from('images')
        .remove([image.storage_path]);

      if (storageError) {
        console.error('Error deleting from storage:', storageError.message);
        // Continue to delete from DB anyway, in case storage file was already deleted or missing
      }

      // 2. Delete from Database
      const { error: dbError } = await supabase
        .from('image_records')
        .delete()
        .eq('id', image.id);

      if (dbError) throw dbError;

      // Reset to page 1 if this was the last item on the current page
      if (images.length === 1 && page > 1) {
        setPage(prev => prev - 1);
      } else {
        fetchImages();
      }
    } catch (err) {
      console.error('Error deleting image:', err);
      alert(`Error al eliminar la imagen: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const formatSize = (bytes) => {
    if (!bytes) return 'N/A';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString('es-ES', options);
  };

  return (
    <div className="viewer-container glass-card">
      <div className="viewer-header">
        <h2>Visor de Imágenes</h2>
        <span className="total-badge">{totalCount} {totalCount === 1 ? 'imagen' : 'imágenes'} cargadas</span>
      </div>

      {loading ? (
        <div className="skeleton-grid">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="skeleton-card card-loading" />
          ))}
        </div>
      ) : images.length === 0 ? (
        <div className="no-images-view">
          <ImageIcon size={48} className="no-images-icon" />
          <p>No se encontraron imágenes.</p>
          <span>Las imágenes que cargues aparecerán aquí.</span>
        </div>
      ) : (
        <>
          <div className="image-grid">
            {images.map((img) => (
              <div key={img.id} className="image-card">
                <div className="image-wrapper" onClick={() => setLightboxImage(img)}>
                  <img 
                    src={img.public_url} 
                    alt={img.original_name} 
                    loading="lazy" 
                  />
                  <div className="image-overlay">
                    <Maximize2 size={24} className="overlay-icon" />
                  </div>
                </div>
                
                <div className="card-info">
                  <span className="image-original-name" title={img.original_name}>
                    {img.original_name}
                  </span>
                  
                  <div className="image-details-row">
                    <span className="detail-item" title="Fecha de carga">
                      <Calendar size={12} />
                      {formatDate(img.created_at)}
                    </span>
                    <span className="detail-item" title="Tamaño en WebP">
                      <HardDrive size={12} />
                      {formatSize(img.size)}
                    </span>
                  </div>

                  <div className="card-actions">
                    <button 
                      onClick={() => handleCopyLink(img.id, img.public_url)}
                      className={`action-btn ${copiedId === img.id ? 'copied' : ''}`}
                      title="Copiar enlace"
                    >
                      {copiedId === img.id ? <Check size={16} /> : <Copy size={16} />}
                      <span>{copiedId === img.id ? 'Copiado' : 'Copiar URL'}</span>
                    </button>

                    <button 
                      onClick={() => handleDeleteImage(img)}
                      className="action-btn delete"
                      disabled={deletingId === img.id}
                      title="Eliminar imagen"
                    >
                      {deletingId === img.id ? (
                        <Loader size={16} className="anim-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="pagination">
              <button 
                onClick={() => handlePageChange(page - 1)} 
                disabled={page === 1}
                className="pag-btn"
                title="Página anterior"
              >
                <ChevronLeft size={20} />
              </button>

              <div className="page-numbers">
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const pageNum = idx + 1;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={`page-num ${page === pageNum ? 'active' : ''}`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              <button 
                onClick={() => handlePageChange(page + 1)} 
                disabled={page === totalPages}
                className="pag-btn"
                title="Siguiente página"
              >
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </>
      )}

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div className="lightbox" onClick={() => setLightboxImage(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <img src={lightboxImage.public_url} alt={lightboxImage.original_name} />
            <div className="lightbox-details">
              <div className="lightbox-text">
                <h3>{lightboxImage.original_name}</h3>
                <p>Nombre WebP: {lightboxImage.name}</p>
                <p>Tamaño: {formatSize(lightboxImage.size)} | Fecha: {formatDate(lightboxImage.created_at)}</p>
              </div>
              <div className="lightbox-actions">
                <a 
                  href={lightboxImage.public_url} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="lightbox-btn"
                >
                  <ExternalLink size={16} />
                  <span>Abrir en nueva pestaña</span>
                </a>
                <button 
                  onClick={() => setLightboxImage(null)} 
                  className="lightbox-btn close"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
