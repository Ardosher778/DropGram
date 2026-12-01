window.DROPGRAM_API_URL = window.DROPGRAM_API_URL || 'https://dropgram.onrender.com';
window.apiUrl = function(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(String(path).replace(/^\//, ''), window.DROPGRAM_API_URL.replace(/\/$/, '') + '/').toString();
};
function readableApiError(data,status){
  const detail=data?.detail;
  if(typeof detail==='string')return detail;
  if(Array.isArray(detail))return detail.map(item=>typeof item==='string'?item:(item?.msg||item?.message||'Xatolik')).join(', ');
  if(detail&&typeof detail==='object')return detail.msg||detail.message||JSON.stringify(detail);
  return `Xatolik (${status})`;
}
window.request = async function(path, options = {}) {
  const headers = new Headers(options.headers || {});
  try{const saved=JSON.parse(localStorage.getItem('dropgram-user')||'null');if(saved?.token)headers.set('Authorization',`Bearer ${saved.token}`);}catch(_){ }
  if(options.body&&!(options.body instanceof FormData))headers.set('Content-Type','application/json');
  const response=await fetch(window.apiUrl(path),{...options,headers});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(readableApiError(data,response.status));
  return data;
};
