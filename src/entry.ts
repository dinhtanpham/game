if (new URLSearchParams(location.search).get('mode') === 'bike') {
  document.title = 'Kadoma Stories — Orange Mamachari';
  void import('./main');
} else {
  void import('./explore/main');
}
