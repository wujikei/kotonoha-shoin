import { useEffect, useState } from 'react';
import type { Book, Edition } from '../data/library';

function database(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('kotonoha-books',1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('catalog', { keyPath: 'id' });
      request.result.createObjectStore('editions');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function get<T>(store:string, id?:string):Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve,reject) => {
      const source = db.transaction(store).objectStore(store);
      const request = id === undefined ? source.getAll() : source.get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export const getLocalEdition = (id:string) => get<Edition>('editions',id);

export function useLocalCatalog(enabled:boolean) {
  const [books, setBooks] = useState<Book[]>([]);
  const [status,setStatus] = useState<'loading'|'error'|'ready'>('loading');
  useEffect(()=>{
    if (!enabled) return;
    let alive = true;
    const refresh = () => get<Book[]>('catalog').then(list=>{
      if (alive) { setBooks(list); setStatus('ready'); }
    }).catch(()=>{ if (alive) setStatus('error'); });
    refresh();
    window.addEventListener('local-books',refresh);
    window.addEventListener('focus',refresh);
    return ()=>{
      alive=false;
      window.removeEventListener('local-books',refresh);
      window.removeEventListener('focus',refresh);
    };
  },[enabled]);
  return { books, status };
}

export async function writeLocalBook(book:Book, edition?:Edition) {
  const db = await database();
  let existing:Book | undefined;
  try {
    await new Promise<void>((resolve,reject) => {
      const transaction = db.transaction(['catalog','editions'],'readwrite');
      const catalog = transaction.objectStore('catalog');
      const editions = transaction.objectStore('editions');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      if (edition) {
        const prior = catalog.get(book.id);
        prior.onsuccess = () => {
          existing=prior.result;
          if (existing) return;
          catalog.add(book);
          editions.add(edition,book.id);
        };
      } else {
        catalog.delete(book.id);
        editions.delete(book.id);
      }
    });
  } finally { db.close(); }
  window.dispatchEvent(new Event('local-books'));
  return existing;
}
