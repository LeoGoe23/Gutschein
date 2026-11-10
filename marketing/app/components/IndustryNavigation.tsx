'use client';

import { useId, useState } from 'react';
import { Collapse, List, ListItemButton, ListItemText } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Link from 'next/link';
import { industryPages } from '../branchen/content';
import styles from './industryNavigation.module.css';

export default function IndustryNavigation({ mobile = false, onNavigate }: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const links = [
    { href: '/branchen', label: 'Alle Branchen' },
    ...industryPages.map((industry) => ({ href: `/branchen/${industry.slug}`, label: industry.name })),
  ];
  const navigate = () => {
    setExpanded(false);
    onNavigate?.();
  };

  if (mobile) {
    return (
      <>
        <ListItemButton aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
          <ListItemText primary="Branchen" />
          <ExpandMoreIcon sx={{ transform: expanded ? 'rotate(180deg)' : 'none' }} />
        </ListItemButton>
        <Collapse in={expanded}>
          <List id={id} disablePadding>
            {links.map((link) => (
              <ListItemButton key={link.href} component={Link} href={link.href} onClick={navigate} sx={{ pl: 4 }}>
                <ListItemText primary={link.label} />
              </ListItemButton>
            ))}
          </List>
        </Collapse>
      </>
    );
  }

  return (
    <details className={styles.dropdown} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary className={styles.trigger}>Branchen<ExpandMoreIcon aria-hidden="true" /></summary>
      <nav className={styles.panel} aria-label="Branchen">
        {links.map((link) => (
          <Link key={link.href} href={link.href} onClick={(event) => {
            const details = event.currentTarget.closest('details');
            if (details) details.open = false;
            navigate();
          }}>{link.label}</Link>
        ))}
      </nav>
    </details>
  );
}
