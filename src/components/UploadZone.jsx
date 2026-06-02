import React, { useState, useCallback, useRef } from 'react';

export default function UploadZone({ onFilesLoaded, hasData }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [fileCount, setFileCount] = useState(0);
  const fileInputRef = useRef(null);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const processFiles = useCallback(async (fileList) => {
    const xlsxFiles = Array.from(fileList).filter(f =>
      f.name.endsWith('.xlsx') || f.name.endsWith('.xls')
    );

    if (xlsxFiles.length === 0) return;

    setIsProcessing(true);
    setFileCount(xlsxFiles.length);

    try {
      const results = [];
      for (const file of xlsxFiles) {
        const buffer = await file.arrayBuffer();
        // Pass along path info if available (from webkitRelativePath)
        const pathName = file.webkitRelativePath || file.name;
        results.push({ buffer, fileName: pathName });
      }
      onFilesLoaded(results);
    } catch (err) {
      console.error('Error processing files:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [onFilesLoaded]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    // Handle both files and directory entries
    const items = e.dataTransfer.items;
    if (items) {
      const filePromises = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i].webkitGetAsEntry?.();
        if (item) {
          filePromises.push(traverseEntry(item));
        }
      }

      if (filePromises.length > 0) {
        Promise.all(filePromises).then(nestedFiles => {
          const allFiles = nestedFiles.flat();
          if (allFiles.length > 0) {
            processFiles(allFiles);
          } else {
            // Fallback to regular files
            processFiles(e.dataTransfer.files);
          }
        });
        return;
      }
    }

    processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileInput = (e) => {
    if (e.target.files?.length > 0) {
      processFiles(e.target.files);
    }
  };

  return (
    <div
      className={`
        relative border-2 border-dashed rounded-xl transition-all duration-300 cursor-pointer
        ${hasData ? 'p-4' : 'p-8'}
        ${isDragging
          ? 'border-cerebras-400 bg-cerebras-500/10 scale-[1.01]'
          : 'border-surface-4 hover:border-cerebras-500/50 bg-surface-1/50 hover:bg-surface-2/50'
        }
        ${!hasData ? 'upload-pulse' : ''}
      `}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={handleClick}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,.xls"
        onChange={handleFileInput}
        className="hidden"
        // webkitdirectory for folder upload support
      />

      {isProcessing ? (
        <div className="flex items-center justify-center gap-3">
          <div className="w-5 h-5 border-2 border-cerebras-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-cerebras-300 font-medium">
            Processing {fileCount} file{fileCount !== 1 ? 's' : ''}…
          </span>
        </div>
      ) : hasData ? (
        <div className="flex items-center justify-center gap-2 text-sm text-slate-400">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>Drop more .xlsx sweeps or click to upload</span>
        </div>
      ) : (
        <div className="text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-xl bg-cerebras-500/10 flex items-center justify-center">
            <svg className="w-6 h-6 text-cerebras-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <div>
            <p className="text-base font-medium text-slate-200">
              Drop perf sweep files here
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Upload <code className="text-cerebras-400 bg-cerebras-500/10 px-1.5 py-0.5 rounded text-xs font-mono">
              .xlsx</code> files — one model, many models, any profile
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Recursively traverse a directory entry to find all files.
 */
async function traverseEntry(entry, path = '') {
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file((file) => {
        // Create a new file with the full path
        const fullPath = path ? `${path}/${file.name}` : file.name;
        Object.defineProperty(file, 'webkitRelativePath', {
          value: fullPath,
          writable: false,
        });
        resolve([file]);
      });
    });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    const entries = await new Promise((resolve) => {
      reader.readEntries(resolve);
    });
    const results = await Promise.all(
      entries.map(e => traverseEntry(e, path ? `${path}/${entry.name}` : entry.name))
    );
    return results.flat();
  }
  return [];
}
