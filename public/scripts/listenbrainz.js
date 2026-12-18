document.addEventListener('DOMContentLoaded', async () => {
  const root = document.getElementById('music-reader');
  if (!root) return;

  const user = encodeURIComponent(root.dataset.user);
  const profileUrl = `https://listenbrainz.org/user/${user}/`;

  async function getTracks(endpoint) {
    const response = await fetch(`https://api.listenbrainz.org/1/user/${user}/${endpoint}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`ListenBrainz returned ${response.status}`);
    const { payload } = await response.json();
    return payload.listens.map(listen => listen.track_metadata).filter(track => track?.track_name);
  }

  function notifyLoaded() {
    window.dispatchEvent(new CustomEvent('music:loaded'));
  }

  function renderProfileFallback() {
    const fallback = document.createElement('div');
    fallback.className = 'music-fallback';

    const message = document.createElement('span');
    message.textContent = 'Recent listens are unavailable.';

    const link = document.createElement('a');
    link.className = 'music-fallback-link';
    link.href = profileUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View recent tracks on ListenBrainz';

    fallback.append(message, link);
    root.replaceChildren(fallback);
  }

  function buildTrackRow(track) {
    const row = document.createElement('div');
    row.className = 'music-track-row';

    const mapping = track.mbid_mapping;
    const release = mapping?.caa_release_mbid || track.additional_info?.release_mbid;
    const placeholder = document.createElement('span');
    placeholder.className = 'music-track-art';
    placeholder.textContent = ':(';
    placeholder.setAttribute('aria-hidden', 'true');
    row.appendChild(placeholder);

    if (release) {
      const art = document.createElement('img');
      art.className = 'music-track-art';
      art.alt = '';
      art.addEventListener('load', () => placeholder.replaceWith(art));
      art.src = `https://coverartarchive.org/release/${encodeURIComponent(release)}/front-250`;
    }

    const info = document.createElement('div');
    info.className = 'music-track-info';

    const title = document.createElement('a');
    title.className = 'music-track-title';
    const recording = mapping?.recording_mbid || track.additional_info?.recording_mbid;
    title.href = recording
      ? `https://listenbrainz.org/track/${encodeURIComponent(recording)}/`
      : `https://musicbrainz.org/search?type=recording&query=${encodeURIComponent(track.track_name + ' ' + (track.artist_name || ''))}`;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    title.textContent = track.track_name;

    const artist = document.createElement('span');
    artist.className = 'music-track-artist';
    artist.textContent = ` — ${track.artist_name || 'Unknown artist'}`;

    info.append(title, artist);
    row.appendChild(info);
    return row;
  }

  try {
    const [history, current] = await Promise.allSettled([
      getTracks('listens?count=6'),
      getTracks('playing-now'),
    ]);
    const nowPlayingTrack = current.value?.[0];
    const recentTracks = history.value || [];
    if (!nowPlayingTrack && !recentTracks.length) {
      if (history.value === null) {
        root.textContent = 'ListenBrainz profile not found.';
      } else if (history.status === 'rejected') {
        renderProfileFallback();
      } else {
        root.textContent = 'No recent tracks found.';
      }
      return;
    }

    const fragment = document.createDocumentFragment();

    if (nowPlayingTrack) {
      const label = document.createElement('span');
      label.className = 'tag music-now-playing';
      label.textContent = 'now playing';
      fragment.appendChild(label);

      const box = document.createElement('div');
      box.className = 'music-now-playing-box';
      box.appendChild(buildTrackRow(nowPlayingTrack));
      fragment.appendChild(box);
    }

    if (recentTracks.length) {
      const list = document.createElement('ul');
      list.className = 'music-track-list';

      recentTracks.forEach((track) => {
        const item = document.createElement('li');
        item.className = 'music-track';
        item.appendChild(buildTrackRow(track));
        list.appendChild(item);
      });

      fragment.appendChild(list);
    }

    root.replaceChildren(fragment);
  } catch (err) {
    console.warn('ListenBrainz recent tracks are unavailable:', err);
    renderProfileFallback();
  } finally {
    notifyLoaded();
  }
});
