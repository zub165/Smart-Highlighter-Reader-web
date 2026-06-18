import { jsPDF } from "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";

// DOM Elements
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const ocrText = document.getElementById('ocrText');
const aiHighlights = document.getElementById('aiHighlights');
const bookmarksList = document.getElementById('bookmarksList');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');

// Buttons
const snapBtn = document.getElementById('snapBtn');
const summarizeBtn = document.getElementById('summarizeBtn');
const exportBtn = document.getElementById('exportBtn');
const processAllBtn = document.getElementById('processAllBtn');
const multiInput = document.getElementById('multiInput');
const speakBtn = document.getElementById('speakBtn');
const copyBtn = document.getElementById('copyBtn');
const clearBtn = document.getElementById('clearBtn');
const bookmarkBtn = document.getElementById('bookmarkBtn');
const toggleCamera = document.getElementById('toggleCamera');
const toggleMode = document.getElementById('toggleMode');
const toggleTheme = document.getElementById('toggleTheme');
const exportNotesBtn = document.getElementById('exportNotesBtn');
const createQuizBtn = document.getElementById('createQuizBtn');
const flashcardsBtn = document.getElementById('flashcardsBtn');

// Modals
const quizModal = document.getElementById('quizModal');
const flashcardsModal = document.getElementById('flashcardsModal');
const closeQuiz = document.getElementById('closeQuiz');
const closeFlashcards = document.getElementById('closeFlashcards');

// State
let currentStream = null;
let isReadingMode = false;
let bookmarks = JSON.parse(localStorage.getItem('bookmarks') || '[]');
let processedPages = 0;
let speechSynthesis = window.speechSynthesis;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  initializeCamera();
  loadBookmarks();
  updateProgress();
  loadTheme();
  setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
  // Camera Functions
  toggleCamera.addEventListener('click', toggleCameraStream);
  snapBtn.addEventListener('click', snapPhoto);

  // Text Functions
  speakBtn.addEventListener('click', speakText);
  copyBtn.addEventListener('click', copyText);
  clearBtn.addEventListener('click', clearText);

  // AI Functions
  summarizeBtn.addEventListener('click', generateHighlights);
  bookmarkBtn.addEventListener('click', addBookmark);

  // Export Functions
  exportBtn.addEventListener('click', exportToPDF);
  exportNotesBtn.addEventListener('click', exportNotes);

  // Study Tools
  createQuizBtn.addEventListener('click', createQuiz);
  flashcardsBtn.addEventListener('click', createFlashcards);

  // UI Controls
  toggleMode.addEventListener('click', toggleReadingMode);
  toggleTheme.addEventListener('click', toggleThemeMode);

  // Batch Processing
  processAllBtn.addEventListener('click', () => multiInput.click());
  multiInput.addEventListener('change', processMultipleImages);

  // Modal Controls
  closeQuiz.addEventListener('click', () => setShowQuizModal(false));
  closeFlashcards.addEventListener('click', () => setShowFlashcardsModal(false));

  // Close modals when clicking outside
  quizModal.addEventListener('click', (e) => {
    if (e.target === quizModal) setShowQuizModal(false);
  });
  flashcardsModal.addEventListener('click', (e) => {
    if (e.target === flashcardsModal) setShowFlashcardsModal(false);
  });
}

// Camera Functions
async function initializeCamera() {
  try {
    currentStream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = currentStream;
    showNotification('Camera initialized successfully', 'success');
  } catch (err) {
    console.error("Camera error:", err);
    showNotification('Camera access denied. Please allow camera access to use OCR features.', 'error');
  }
}

async function toggleCameraStream() {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    currentStream = null;
    toggleCamera.textContent = '📷 Enable Camera';
    showNotification('Camera disabled', 'info');
  } else {
    await initializeCamera();
    toggleCamera.textContent = '🔄 Disable Camera';
  }
}

// OCR Functions
async function snapPhoto() {
  if (!currentStream) {
    showNotification('Please enable camera first', 'warning');
    return;
  }
  
  // Add loading state
  snapBtn.classList.add('loading');
  snapBtn.textContent = '🔄 Processing...';
  
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.drawImage(video, 0, 0);
  setOcrText("🔄 Running OCR...");

  try {
    const result = await Tesseract.recognize(canvas, 'eng');
    setOcrText(result.data.text.trim());
    
    // Draw bounding boxes
    result.data.words.forEach(w => {
      ctx.strokeStyle = "rgba(255, 255, 0, 0.8)";
      ctx.lineWidth = 2;
      ctx.strokeRect(w.bbox.x0, w.bbox.y0, w.bbox.x1 - w.bbox.x0, w.bbox.y1 - w.bbox.y0);
    });
    
    processedPages++;
    updateProgress();
    showNotification('OCR completed successfully', 'success');
  } catch (e) {
    setOcrText("❌ OCR failed.");
    showNotification('OCR error: ' + e.message, 'error');
  } finally {
    // Remove loading state
    snapBtn.classList.remove('loading');
    snapBtn.textContent = '📸 Snap Page';
  }
}

// Text-to-Speech
function speakText() {
  const text = ocrText.innerText.trim();
  if (!text) {
    showNotification('No text to read aloud', 'warning');
    return;
  }
  
  if (speechSynthesis.speaking) {
    speechSynthesis.cancel();
    speakBtn.textContent = "🔊 Read Aloud";
    showNotification('Speech stopped', 'info');
  } else {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1;
    speechSynthesis.speak(utterance);
    speakBtn.textContent = "⏸️ Pause";
    showNotification('Reading text aloud', 'info');
  }
}

// Copy Text
async function copyText() {
  const text = ocrText.innerText.trim();
  if (!text) {
    showNotification('No text to copy', 'warning');
    return;
  }
  
  try {
    await navigator.clipboard.writeText(text);
    showNotification('Text copied to clipboard', 'success');
  } catch (err) {
    showNotification('Failed to copy text', 'error');
  }
}

// Clear Text
function clearText() {
  setOcrText('');
  setAiHighlights('');
  showNotification('Text cleared', 'info');
}

// AI Summarization
async function generateHighlights() {
  const fullText = ocrText.innerText.trim();
  if (!fullText) {
    showNotification('No text to summarize', 'warning');
    return;
  }
  
  // Add loading state
  summarizeBtn.classList.add('loading');
  summarizeBtn.textContent = '🔄 Generating...';
  setAiHighlights("🤖 Generating highlights...");

  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: fullText })
    });
    if (!res.ok) throw new Error("AI summarization failed.");
    const result = await res.json();
    setAiHighlights(result.summary);
    showNotification('Highlights generated successfully', 'success');
  } catch (e) {
    setAiHighlights("❌ AI summarization failed.");
    showNotification(e.message, 'error');
  } finally {
    // Remove loading state
    summarizeBtn.classList.remove('loading');
    summarizeBtn.textContent = '🤖 Generate';
  }
}

// Bookmarking
function addBookmark() {
  const text = ocrText.innerText.trim();
  const highlights = aiHighlights.innerText.trim();
  
  if (!text && !highlights) {
    showNotification('No content to bookmark', 'warning');
    return;
  }
  
  const bookmark = {
    id: Date.now(),
    timestamp: new Date().toLocaleString(),
    text: text,
    highlights: highlights
  };
  
  bookmarks.push(bookmark);
  saveBookmarks();
  loadBookmarks();
  
  showNotification('Bookmark added successfully', 'success');
}

function saveBookmarks() {
  localStorage.setItem('bookmarks', JSON.stringify(bookmarks));
}

function loadBookmarks() {
  bookmarksList.innerHTML = '';
  bookmarks.forEach(bookmark => {
    const bookmarkEl = document.createElement('div');
    bookmarkEl.className = 'bookmark-item';
    bookmarkEl.innerHTML = `
      <div class="bookmark-header">
        <span class="bookmark-time">${bookmark.timestamp}</span>
        <button onclick="deleteBookmark(${bookmark.id})" class="delete-btn">🗑️</button>
      </div>
      <div class="bookmark-content">
        <strong>Text:</strong> ${bookmark.text.substring(0, 100)}${bookmark.text.length > 100 ? '...' : ''}
        ${bookmark.highlights ? `<br><strong>Highlights:</strong> ${bookmark.highlights.substring(0, 100)}${bookmark.highlights.length > 100 ? '...' : ''}` : ''}
      </div>
    `;
    bookmarksList.appendChild(bookmarkEl);
  });
}

function deleteBookmark(id) {
  bookmarks = bookmarks.filter(b => b.id !== id);
  saveBookmarks();
  loadBookmarks();
  showNotification('Bookmark deleted', 'info');
}

// Progress Tracking
function updateProgress() {
  progressText.textContent = `Pages processed: ${processedPages}`;
  const progressPercent = Math.min((processedPages / 10) * 100, 100);
  progressFill.style.width = `${progressPercent}%`;
}

// Export Functions
function exportToPDF() {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("📚 Smart Highlighter Reader - Book Highlights", 10, 20);
  doc.setFontSize(12);
  doc.text(`Generated on: ${new Date().toLocaleString()}`, 10, 30);
  doc.text(`Pages processed: ${processedPages}`, 10, 40);
  
  let yPos = 50;
  
  if (ocrText.innerText.trim()) {
    doc.setFontSize(14);
    doc.text("📖 Extracted Text:", 10, yPos);
    yPos += 10;
    doc.setFontSize(10);
    const textLines = doc.splitTextToSize(ocrText.innerText, 180);
    doc.text(textLines, 10, yPos);
    yPos += textLines.length * 5 + 10;
  }
  
  if (aiHighlights.innerText.trim()) {
    doc.setFontSize(14);
    doc.text("⭐ AI Highlights:", 10, yPos);
    yPos += 10;
    doc.setFontSize(10);
    const highlightLines = doc.splitTextToSize(aiHighlights.innerText, 180);
    doc.text(highlightLines, 10, yPos);
  }
  
  doc.save("book_highlights.pdf");
  showNotification('PDF exported successfully', 'success');
}

function exportNotes() {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("📝 Study Notes", 10, 20);
  doc.setFontSize(12);
  doc.text(`Generated on: ${new Date().toLocaleString()}`, 10, 30);
  
  let yPos = 40;
  bookmarks.forEach((bookmark, index) => {
    if (yPos > 250) {
      doc.addPage();
      yPos = 20;
    }
    
    doc.setFontSize(12);
    doc.text(`Bookmark ${index + 1} - ${bookmark.timestamp}`, 10, yPos);
    yPos += 8;
    doc.setFontSize(10);
    
    if (bookmark.text) {
      const textLines = doc.splitTextToSize(bookmark.text, 180);
      doc.text(textLines, 10, yPos);
      yPos += textLines.length * 5 + 5;
    }
    
    if (bookmark.highlights) {
      const highlightLines = doc.splitTextToSize(bookmark.highlights, 180);
      doc.text(highlightLines, 10, yPos);
      yPos += highlightLines.length * 5 + 10;
    }
  });
  
  doc.save("study_notes.pdf");
  showNotification('Study notes exported successfully', 'success');
}

// Study Tools
async function createQuiz() {
  const text = ocrText.innerText.trim();
  if (!text) {
    showNotification('No text to create quiz from', 'warning');
    return;
  }
  
  createQuizBtn.classList.add('loading');
  createQuizBtn.textContent = '🔄 Generating...';
  
  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        text: text,
        task: "Create 5 multiple choice questions based on this text"
      })
    });
    
    if (!res.ok) throw new Error("Quiz generation failed.");
    const result = await res.json();
    
    document.getElementById('quizContent').innerHTML = `
      <div class="quiz-questions">
        ${result.summary.split('\n').map(q => `<p>${q}</p>`).join('')}
      </div>
    `;
    setShowQuizModal(true);
    showNotification('Quiz generated successfully', 'success');
  } catch (e) {
    showNotification('Failed to generate quiz: ' + e.message, 'error');
  } finally {
    createQuizBtn.classList.remove('loading');
    createQuizBtn.textContent = '❓ Create Quiz';
  }
}

async function createFlashcards() {
  const text = ocrText.innerText.trim();
  if (!text) {
    showNotification('No text to create flashcards from', 'warning');
    return;
  }
  
  flashcardsBtn.classList.add('loading');
  flashcardsBtn.textContent = '🔄 Generating...';
  
  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        text: text,
        task: "Create 5 flashcards with key terms and definitions"
      })
    });
    
    if (!res.ok) throw new Error("Flashcard generation failed.");
    const result = await res.json();
    
    document.getElementById('flashcardsContent').innerHTML = `
      <div class="flashcards">
        ${result.summary.split('\n').map(card => `<div class="flashcard">${card}</div>`).join('')}
      </div>
    `;
    setShowFlashcardsModal(true);
    showNotification('Flashcards generated successfully', 'success');
  } catch (e) {
    showNotification('Failed to generate flashcards: ' + e.message, 'error');
  } finally {
    flashcardsBtn.classList.remove('loading');
    flashcardsBtn.textContent = '🃏 Flashcards';
  }
}

// Modal Controls
function setShowQuizModal(show) {
  quizModal.style.display = show ? 'block' : 'none';
}

function setShowFlashcardsModal(show) {
  flashcardsModal.style.display = show ? 'block' : 'none';
}

// Theme Functions
function toggleThemeMode() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const newTheme = isDark ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
  
  toggleTheme.textContent = newTheme === 'dark' ? '☀️' : '🌙';
  showNotification(`${newTheme} theme activated`, 'info');
}

function loadTheme() {
  const theme = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', theme);
  toggleTheme.textContent = theme === 'dark' ? '☀️' : '🌙';
}

// Reading Mode Toggle
function toggleReadingMode() {
  isReadingMode = !isReadingMode;
  document.body.classList.toggle('reading-mode', isReadingMode);
  toggleMode.textContent = isReadingMode ? "📷 Camera Mode" : "📖 Reading Mode";
  showNotification(`${isReadingMode ? 'Reading' : 'Camera'} mode activated`, 'info');
}

// Process multiple images
async function processMultipleImages(event) {
  const files = event.target.files;
  if (!files.length) {
    showNotification('Select multiple images', 'warning');
    return;
  }

  processAllBtn.classList.add('loading');
  processAllBtn.textContent = '🔄 Processing...';
  
  let combinedText = "";

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const img = new Image();
    img.src = URL.createObjectURL(file);
    
    await new Promise(res => {
      img.onload = async () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        try {
          const result = await Tesseract.recognize(canvas, 'eng');
          combinedText += `--- Page ${i + 1} ---\n${result.data.text}\n\n`;
          processedPages++;
          updateProgress();
        } catch (e) {
          combinedText += `--- Page ${i + 1} ---\n[OCR failed for this page]\n\n`;
        }
        res();
      };
    });
  }

  setOcrText(combinedText);
  showNotification(`OCR completed for ${files.length} pages!`, 'success');
  
  processAllBtn.classList.remove('loading');
  processAllBtn.textContent = '📑 Process Multiple Pages';
}

// Utility Functions
function setOcrText(text) {
  ocrText.innerText = text;
}

function setAiHighlights(text) {
  aiHighlights.innerText = text;
}

// Notification System
function showNotification(message, type = 'info') {
  // Create notification element
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.innerHTML = `
    <div class="notification-content">
      <span class="notification-message">${message}</span>
      <button class="notification-close">×</button>
    </div>
  `;
  
  // Add styles
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : type === 'warning' ? '#f59e0b' : '#6366f1'};
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    z-index: 1000;
    transform: translateX(100%);
    transition: transform 0.3s ease;
    max-width: 300px;
  `;
  
  document.body.appendChild(notification);
  
  // Animate in
  setTimeout(() => {
    notification.style.transform = 'translateX(0)';
  }, 100);
  
  // Auto remove after 5 seconds
  setTimeout(() => {
    notification.style.transform = 'translateX(100%)';
    setTimeout(() => {
      document.body.removeChild(notification);
    }, 300);
  }, 5000);
  
  // Close button
  notification.querySelector('.notification-close').addEventListener('click', () => {
    notification.style.transform = 'translateX(100%)';
    setTimeout(() => {
      document.body.removeChild(notification);
    }, 300);
  });
}

// Global functions for bookmark deletion
window.deleteBookmark = deleteBookmark;
