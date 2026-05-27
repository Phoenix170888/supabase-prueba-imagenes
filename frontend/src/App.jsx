import React, { useState } from 'react';
import ImageUploader from './components/ImageUploader';
import ImageViewer from './components/ImageViewer';
import { Image as ImageIcon } from 'lucide-react';

function App() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const handleUploadComplete = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  return (
    <div className="app-wrapper">
      <header className="app-header">
        <div className="header-logo">
          <div className="logo-icon-wrapper">
            <ImageIcon size={32} className="logo-icon" />
          </div>
          <h1>WebP Image Cloud Manager</h1>
        </div>
        <p className="header-tagline">
          Optimiza y gestiona tus imágenes convirtiéndolas al formato moderno WebP y almacenándolas de forma segura en la nube.
        </p>
      </header>

      <main className="app-main">
        {/* Upload Component */}
        <section className="section-upload">
          <ImageUploader onUploadComplete={handleUploadComplete} />
        </section>

        {/* View Component */}
        <section className="section-viewer">
          <ImageViewer refreshTrigger={refreshTrigger} />
        </section>
      </main>

      <footer className="app-footer">
        <p>&copy; {new Date().getFullYear()} WebP Image Cloud Manager. Creado con React, Supabase y CSS Vanilla Premium.</p>
      </footer>
    </div>
  );
}

export default App;
