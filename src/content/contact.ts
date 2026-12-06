export interface ContactLink {
  label: string;
  url: string;
}

// Add your contact details and public profile links below.
export const contact = {
  invitation: { en: '', zh: '' },
  email: '',
  links: [] as ContactLink[],
  // Example:
  // invitation: { en: 'Feel free to reach out.', zh: '欢迎联系交流。' },
  // email: 'you@domain.com',
  // links: [
  //   { label: 'GitHub', url: 'https://github.com/yourname' },
  //   { label: 'Google Scholar', url: 'https://scholar.google.com/...' },
  // ],
};
