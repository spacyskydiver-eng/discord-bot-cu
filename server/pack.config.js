// The player modpack on the /pack page. Until a release is posted the page shows a placeholder: fill these in
// when one is (version, a direct download link and the file size as players should read it, e.g. '1.2 MB').
module.exports = {
  version: null,
  url: null,
  size: null,
  // the server's mod lock: false while it only logs (the 21 Nov test), true once it refuses (at the event, around Easter 2027)
  lockEnforced: false,
};
