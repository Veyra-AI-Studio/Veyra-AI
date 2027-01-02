import { useEffect, useState } from 'react';
import { ImagePlus, Check, Play, Pause } from 'lucide-react';
type Wall = { name: string; file?: Blob; paused?: boolean };
function save(key: string, value?: Wall): Promise<Wall> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('veyra-appearance', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('walls');
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const db = r.result,
        t = db.transaction('walls', value ? 'readwrite' : 'readonly'),
        s = t.objectStore('walls');
      const q = value ? s.put(value, key) : s.get(key);
      t.oncomplete = () => {
        resolve(value || q.result || { name: 'Minimal' });
        db.close();
      };
      t.onabort = () => {
        reject(t.error);
        db.close();
      };
    };
  });
}
export function useWall(scope: string) {
  const [wall, set] = useState<Wall>({ name: 'Minimal' }),
    [url, src] = useState(''),
    [problem, warn] = useState('');
  useEffect(() => {
    let live = true;
    save(scope)
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [scope]);
  useEffect(() => {
    const u = wall.file ? URL.createObjectURL(wall.file) : '';
    src(u);
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [wall.file]);
  async function change(v: Wall) {
    warn('');
    try {
      await save(scope, v);
      set(v);
    } catch {
      set(v);
      warn('Storage unavailable. This change only lasts for this tab.');
    }
  }
  async function upload(file: File) {
    const video = ['video/mp4', 'video/webm'].includes(file.type);
    if (
      (!video && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) ||
      file.size > (video ? 40 : 8) * 1024 * 1024
    )
      return warn('Use JPG, PNG or WebP up to 8 MB, or MP4 or WebM up to 40 MB.');
    const u = URL.createObjectURL(file);
    try {
      const el = video ? document.createElement('video') : new Image();
      await new Promise<void>((resolve, reject) => {
        el.onerror = reject;
        el.onload = () => resolve();
        el.onloadedmetadata = () => resolve();
        el.src = u;
      });
      if (
        el instanceof HTMLVideoElement
          ? el.videoWidth * el.videoHeight > 2200000
          : el.naturalWidth * el.naturalHeight > 17000000
      )
        throw Error();
      await change({
        name: video ? 'Video' : 'Photo',
        file,
        paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
      });
    } catch {
      warn('Try a supported image under 17 megapixels or a video up to 1080p.');
    } finally {
      URL.revokeObjectURL(u);
    }
  }
  const video = wall.name === 'Video';
  const panel = (
    <div className="wallPanel">
      <b>Chat background</b>
      <div className={'wallPreview ' + wall.name}>
        {url && (video ? null : <img src={url} alt="" />)}
        <span>{wall.name}</span>
      </div>
      <div className="wallTiles">
        {['Minimal', 'Dusk', 'Aurora', 'Ember', 'Midnight'].map((k) => (
          <button key={k} aria-pressed={wall.name === k} onClick={() => change({ name: k })}>
            <i className={k}>{wall.name === k && <Check />}</i>
            {k}
          </button>
        ))}
      </div>
      <label className="soft">
        <ImagePlus />
        Choose image or video
        <input
          type="file"
          accept="image/jpeg,image/webp,image/png,video/mp4,video/webm"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = '';
          }}
        />
      </label>
      {video && (
        <button className="soft" onClick={() => change({ ...wall, paused: !wall.paused })}>
          {wall.paused ? (
            <>
              <Play />
              Play video
            </>
          ) : (
            <>
              <Pause />
              Pause video
            </>
          )}
        </button>
      )}
      <p>
        JPG, PNG or WebP up to 8 MB · MP4 or WebM up to 40 MB. Videos loop silently. Stored only in
        this browser. Choose a preset to remove the upload.
      </p>
      <p role="status">{problem}</p>
    </div>
  );
  return {
    panel,
    background:
      wall.name === 'Dusk' ? null : (
        <div className={'wallFull ' + wall.name}>
          {url &&
            (video ? (
              <video
                key={String(wall.paused)}
                muted
                loop
                playsInline
                autoPlay={!wall.paused}
                src={url}
              />
            ) : (
              <img alt="" src={url} />
            ))}
        </div>
      ),
  };
}
