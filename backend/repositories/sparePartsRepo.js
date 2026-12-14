import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { sparePartFromRow } from './mappers.js';

const COLUMNS = `
  part_id, name, category, current_stock, min_stock_threshold, unit_cost,
  compatible_machine_categories, bin_location, created_at, updated_at
`;

export async function findAll() {
  if (isPgActive()) {
    const { rows } = await query(`select ${COLUMNS} from spare_parts order by part_id`);
    return rows.map(sparePartFromRow);
  }
  return fallbackStore.spareParts;
}

export async function findById(partId, client = null, forUpdate = false) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from spare_parts where part_id = $1${forUpdate ? ' for update' : ''}`,
      [partId],
      client
    );
    return sparePartFromRow(rows[0]);
  }
  return fallbackStore.spareParts.find((p) => p.partId === partId) || null;
}

export async function update(part, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `update spare_parts set
         name = $2, category = $3, current_stock = $4,
         min_stock_threshold = $5, unit_cost = $6,
         compatible_machine_categories = $7, bin_location = $8,
         updated_at = now()
       where part_id = $1
       returning ${COLUMNS}`,
      [
        part.partId,
        part.name,
        part.category,
        part.currentStock,
        part.minStockThreshold,
        part.unitCost,
        part.compatibleMachineCategories || [],
        part.binLocation || ''
      ],
      client
    );
    return sparePartFromRow(rows[0]);
  }

  const stored = fallbackStore.spareParts.find((p) => p.partId === part.partId);
  if (!stored) return null;
  Object.assign(stored, part, { updatedAt: new Date() });
  return stored;
}
