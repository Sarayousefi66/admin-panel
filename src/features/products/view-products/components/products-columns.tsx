import type { ColumnDef } from '@tanstack/react-table';

import { Link } from '@/i18n/navigation';

import { ProductImage } from '../../shared/components/product-image';
import type { Product } from '../../shared/types/product.types';
import { ProductActions } from './product-actions';

type ProductColumnTranslationKey = 'title' | 'price' | 'actions';

type ProductColumnTranslator = (
  key: ProductColumnTranslationKey,
) => string;

export function createProductColumns(
  t: ProductColumnTranslator,
): ColumnDef<Product>[] {
  return [
    {
      accessorKey: 'title',
      header: t('title'),
      cell: ({ row }) => (
        <Link
          href={`/products/${row.original.id}`}
          className={[
            'flex min-w-0 items-center gap-3',
            'font-medium text-foreground hover:text-primary hover:underline',
            'focus-visible:rounded-sm focus-visible:outline-none',
            'focus-visible:ring-2 focus-visible:ring-ring',
          ].join(' ')}
        >
          <ProductImage
            src={row.original.image}
            alt=""
            variant="thumbnail"
          />

          <span className="min-w-0 truncate text-sm">
            {row.original.title}
          </span>
        </Link>
      ),
    },
    {
      accessorKey: 'price',
      header: t('price'),
      cell: ({ row }) => (
        <span className="text-sm tabular-nums">
          {row.original.price}
        </span>
      ),
    },
    {
      id: 'actions',
      header: t('actions'),
      size: 64,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <ProductActions id={row.original.id} />
        </div>
      ),
    },
  ];
}