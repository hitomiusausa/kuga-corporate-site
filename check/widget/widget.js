document.getElementById('widget-form').addEventListener('submit',event=>{
  const form=event.currentTarget;
  form.action='https://kugainc.com/check/?src=widget#url='+encodeURIComponent(document.getElementById('url').value.trim());
  // The URL fragment is not sent to the hosting server. No automatic audit.
  form.method='get';form.rel='noopener';
});
