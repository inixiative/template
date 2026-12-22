const joinNavPath = (parentPath: string | null, path: string): string => {
  if (!parentPath) return path;
  if (!path.startsWith('/')) return path;
  if (path.startsWith(`${parentPath}/`)) return path;
  if (parentPath === '/') return path;
  return `${parentPath}${path}`;
};

type FlatNavItem = { path?: string; items?: FlatNavItem[] };

export const flattenNavPaths = (items: FlatNavItem[]): string[] => {
  const paths: string[] = [];
  const visit = (itemList: FlatNavItem[], parentPath: string | null = null) => {
    if (!itemList) return;
    for (const item of itemList) {
      const resolvedPath = item.path ? joinNavPath(parentPath, item.path) : parentPath;
      if (resolvedPath) paths.push(resolvedPath);
      if (item.items?.length) visit(item.items, resolvedPath);
    }
  };
  visit(items);
  return paths;
};
