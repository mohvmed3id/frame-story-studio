/**
 * "Send to FRAME" bookmark. Letterboxd blocks server requests for profile pages,
 * so this runs in the user's own browser on their profile and hands the username,
 * display name and avatar URL to FRAME's /connect page in the URL fragment.
 */
export function buildBookmarklet(frameOrigin: string): string {
  const code = `(function(){
var parts=location.pathname.split('/').filter(Boolean);
if(!/(^|\\.)letterboxd\\.com$/.test(location.hostname)||parts.length!==1||/^(films|lists|members|journal|activity|settings|search|sign-in|pro)$/i.test(parts[0])){
alert('Open your Letterboxd profile page, then use Send to FRAME again.');return;}
var img=document.querySelector('.profile-avatar img, .profile-summary .avatar img, .profile-header .avatar img');
var og=document.querySelector('meta[property="og:image"]');
var avatar=img?img.src:'';
if(!avatar&&og&&/\\/avatar\\/|gravatar\\.com/.test(og.content)){avatar=og.content;}
var name=document.querySelector('.person-display-name .label')||document.querySelector('.person-display-name .displayname');
location.href=${JSON.stringify(frameOrigin)}+'/connect#'+new URLSearchParams({u:parts[0],n:name?name.textContent.trim():'',a:avatar});
})();`;
  return `javascript:${encodeURIComponent(code)}`;
}
