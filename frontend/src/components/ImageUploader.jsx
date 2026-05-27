import React, { useState, useRef } from 'react';
import { supabase } from '../supabaseClient';
import { UploadCloud, Image as ImageIcon, CheckCircle, AlertCircle, Loader } from 'lucide-react';

export default function ImageUploader({ onUploadComplete }) {
  const [dragActive, setDragActive] = useState(false);
  const [files, setFiles] = useState([]);
  const fileInputRef = useRef(null);

  // Handle drag events
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  // Handle drop event
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(Array.from(e.dataTransfer.files));
    }
  };

  // Handle file selection
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFiles(Array.from(e.target.files));
    }
  };

  // Process files
  const handleFiles = (selectedFiles) => {
    // Filter out non-images
    const imageFiles = selectedFiles.filter(file => file.type.startsWith('image/'));
    
    if (imageFiles.length === 0) {
      alert('Por favor selecciona únicamente archivos de imagen.');
      return;
    }

    const newFiles = imageFiles.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      file: file,
      name: file.name,
      status: 'idle', // idle, converting, uploading, success, error
      progress: 0,
      errorMsg: ''
    }));

    setFiles(prev => [...prev, ...newFiles]);
    newFiles.forEach(fileObj => uploadImageProcess(fileObj));
  };

  // WebP conversion and upload process
  const uploadImageProcess = async (fileObj) => {
    const updateFileStatus = (status, progress = 0, errorMsg = '', extraProps = {}) => {
      setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status, progress, errorMsg, ...extraProps } : f));
    };

    try {
      // 1. Convert to WebP
      updateFileStatus('converting', 20);
      const webpBlob = await convertToWebP(fileObj.file);
      updateFileStatus('uploading', 50);

      // 2. Prepare upload path and names
      const originalName = fileObj.name;
      const baseName = originalName.substring(0, originalName.lastIndexOf('.')) || originalName;
      const webpOriginalName = `${baseName}.webp`;
      const sanitizedBaseName = baseName.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      const uniqueId = Math.random().toString(36).substring(2, 7);
      const webpFileName = `${Date.now()}-${sanitizedBaseName}-${uniqueId}.webp`;
      const storagePath = `public/${webpFileName}`;

      // 3. Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('images')
        .upload(storagePath, webpBlob, {
          contentType: 'image/webp',
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) throw new Error(`Error al subir a storage: ${uploadError.message}`);
      
      updateFileStatus('uploading', 80);

      // 4. Get Public URL
      const { data: urlData } = supabase.storage
        .from('images')
        .getPublicUrl(storagePath);
      
      const publicUrl = urlData.publicUrl;

      // 5. Insert Record to Database
      const { error: dbError } = await supabase
        .from('image_records')
        .insert({
          name: webpFileName,
          original_name: webpOriginalName,
          storage_path: storagePath,
          public_url: publicUrl,
          size: webpBlob.size
        });

      if (dbError) throw new Error(`Error en base de datos: ${dbError.message}`);

      updateFileStatus('success', 100, '', { name: webpOriginalName });
      
      // Trigger update on parent component
      if (onUploadComplete) {
        onUploadComplete();
      }

    } catch (err) {
      console.error('Error procesando archivo:', err);
      updateFileStatus('error', 0, err.message || 'Error desconocido.');
    }
  };

  // Convert image to WebP client side
  const convertToWebP = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          
          canvas.toBlob((blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Conversión de canvas a Blob fallida.'));
            }
          }, 'image/webp', 0.85); // 0.85 quality
        };
        img.onerror = () => reject(new Error('Error al cargar la imagen en memoria.'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Error al leer el archivo de imagen.'));
      reader.readAsDataURL(file);
    });
  };

  const triggerFileInput = () => {
    fileInputRef.current.click();
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="upload-container glass-card">
      <div 
        className={`drop-zone ${dragActive ? 'drag-active' : ''}`}
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileInput}
      >
        <input 
          ref={fileInputRef}
          type="file" 
          multiple 
          accept="image/*" 
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        
        <div className="drop-zone-content">
          <UploadCloud className="upload-icon anim-float" size={56} />
          <h3>Arrastra tus imágenes aquí</h3>
          <p>o haz clic para buscar archivos locales</p>
          <span className="file-info">Las imágenes se convertirán automáticamente a WebP</span>
        </div>
      </div>

      {files.length > 0 && (
        <div className="upload-list">
          <h4>Progreso de Cargas</h4>
          <div className="upload-items-wrapper">
            {files.map((fileObj) => (
              <div key={fileObj.id} className="upload-item">
                <div className="item-details">
                  <div className="item-icon-wrapper">
                    <ImageIcon size={20} className="icon-image" />
                  </div>
                  <div className="item-meta">
                    <span className="item-name" title={fileObj.name}>{fileObj.name}</span>
                    <span className="item-size-status">
                      {formatSize(fileObj.file.size)} &bull; {
                        fileObj.status === 'converting' ? 'Convirtiendo a WebP...' :
                        fileObj.status === 'uploading' ? 'Subiendo...' :
                        fileObj.status === 'success' ? 'Completado' :
                        fileObj.status === 'error' ? 'Error' : 'Esperando...'
                      }
                    </span>
                  </div>
                </div>

                <div className="item-actions">
                  {fileObj.status === 'converting' || fileObj.status === 'uploading' ? (
                    <Loader className="anim-spin spinner-icon" size={18} />
                  ) : fileObj.status === 'success' ? (
                    <CheckCircle className="icon-success" size={18} />
                  ) : fileObj.status === 'error' ? (
                    <AlertCircle className="icon-error" size={18} title={fileObj.errorMsg} />
                  ) : null}
                </div>

                <div 
                  className={`item-progress-bar ${fileObj.status}`}
                  style={{ width: `${fileObj.progress}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
