import { useColorScheme } from '../diagrams/useScheme';
import { useInstanceTheme } from './index';

export function BrandLogo() {
  const scheme = useColorScheme();
  const theme = useInstanceTheme();

  return <img src={scheme === 'dark' ? (theme.darkLogo ?? theme.logo) : theme.logo} width="24" height="24" alt="" />;
}

export function Brand({ className = '' }: { className?: string }) {
  return <span className={`inline-flex items-center gap-2 ${className}`}>
    <BrandLogo />
    <span>{useInstanceTheme().name}</span>
  </span>;
}
