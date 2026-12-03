import { seedVenues } from "../data/venues.js";
import { isVenueType } from "../utils/venueHours.js";
import { apiDelete, apiGet, apiPost, apiPut } from "./apiClient.js";

/**
 * Swap point for the real backend: set USE_MOCK to false once KHub.Api
 * exposes the /api/venues endpoints. No UI code needs to change.
 */
export const USE_MOCK = true;

const STORAGE_KEY = "khub-venues-mock-v1";

/** Deep copy so callers can never mutate the seed or the stored state. */
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    /* corrupted or unavailable storage — fall back to seed data */
  }
  return clone(seedVenues);
}

function writeStore(store) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* storage full or blocked — keep the in-memory copy only */
  }
}

function findVenue(store, id) {
  const venue = store.find((entry) => entry.id === id);
  if (!venue) throw new Error("venues.errors.notFound");
  return venue;
}

/** Runs `mutator` against a copy of the store, persists it, returns the venue. */
function mutate(id, mutator) {
  const store = readStore();
  const venue = findVenue(store, id);
  mutator(venue);
  writeStore(store);
  return clone(venue);
}

function nextId(prefix, existing) {
  let index = existing.length + 1;
  let candidate = `${prefix}-${index}`;
  while (existing.some((entry) => entry.id === candidate)) {
    index += 1;
    candidate = `${prefix}-${index}`;
  }
  return candidate;
}

/* --------------------------------------------------------------- mock */

const mockRepository = {
  async listVenues(type) {
    const store = readStore();
    const filtered = isVenueType(type)
      ? store.filter((venue) => venue.type === type)
      : store;
    return clone(filtered);
  },

  async getVenue(type, id) {
    const store = readStore();
    const venue = store.find((entry) => entry.id === id);
    if (!venue) return null;
    if (isVenueType(type) && venue.type !== type) return null;
    return clone(venue);
  },

  async updateVenue(id, patch) {
    return mutate(id, (venue) => {
      if (patch.name !== undefined) venue.name = patch.name;
      if (patch.description !== undefined) venue.description = patch.description;
      if (patch.image !== undefined) venue.image = patch.image;
    });
  },

  async setWorkingHours(id, workingHours) {
    if (!Array.isArray(workingHours) || workingHours.length !== 7) {
      throw new Error("venues.errors.hoursInvalid");
    }
    return mutate(id, (venue) => {
      venue.workingHours = clone(workingHours);
    });
  },

  async setManualOverride(id, manualOverride) {
    if (!["auto", "open", "closed"].includes(manualOverride)) {
      throw new Error("venues.errors.overrideInvalid");
    }
    return mutate(id, (venue) => {
      venue.manualOverride = manualOverride;
    });
  },

  async addCategory(id, name) {
    return mutate(id, (venue) => {
      venue.menuCategories.push({
        id: nextId("category", venue.menuCategories),
        name: clone(name),
        sortOrder: venue.menuCategories.length,
        items: [],
      });
    });
  },

  async updateCategory(id, categoryId, name) {
    return mutate(id, (venue) => {
      const category = venue.menuCategories.find((entry) => entry.id === categoryId);
      if (!category) throw new Error("venues.errors.categoryNotFound");
      category.name = clone(name);
    });
  },

  async deleteCategory(id, categoryId) {
    return mutate(id, (venue) => {
      const index = venue.menuCategories.findIndex((entry) => entry.id === categoryId);
      if (index === -1) throw new Error("venues.errors.categoryNotFound");
      venue.menuCategories.splice(index, 1);
      venue.menuCategories.forEach((entry, position) => {
        entry.sortOrder = position;
      });
    });
  },

  async addItem(id, payload) {
    return mutate(id, (venue) => {
      const category = venue.menuCategories.find(
        (entry) => entry.id === payload.categoryId
      );
      if (!category) throw new Error("venues.errors.categoryNotFound");
      category.items.push({
        id: nextId("item", category.items),
        categoryId: category.id,
        name: clone(payload.name),
        description: clone(payload.description ?? { ar: "", en: "", fr: "" }),
        price: Number(payload.price),
        image: payload.image ?? "",
        isAvailable: payload.isAvailable ?? true,
      });
    });
  },

  async updateItem(id, itemId, patch) {
    return mutate(id, (venue) => {
      let target = null;
      for (const category of venue.menuCategories) {
        const item = category.items.find((entry) => entry.id === itemId);
        if (item) {
          target = item;
          break;
        }
      }
      if (!target) throw new Error("venues.errors.itemNotFound");

      if (patch.name !== undefined) target.name = clone(patch.name);
      if (patch.description !== undefined) target.description = clone(patch.description);
      if (patch.price !== undefined) target.price = Number(patch.price);
      if (patch.image !== undefined) target.image = patch.image;
      if (patch.isAvailable !== undefined) target.isAvailable = Boolean(patch.isAvailable);

      if (patch.categoryId !== undefined && patch.categoryId !== target.categoryId) {
        const destination = venue.menuCategories.find(
          (entry) => entry.id === patch.categoryId
        );
        if (!destination) throw new Error("venues.errors.categoryNotFound");
        for (const category of venue.menuCategories) {
          const index = category.items.findIndex((entry) => entry.id === itemId);
          if (index !== -1) {
            category.items.splice(index, 1);
            break;
          }
        }
        target.categoryId = destination.id;
        destination.items.push(target);
      }
    });
  },

  async deleteItem(id, itemId) {
    return mutate(id, (venue) => {
      for (const category of venue.menuCategories) {
        const index = category.items.findIndex((entry) => entry.id === itemId);
        if (index !== -1) {
          category.items.splice(index, 1);
          return;
        }
      }
      throw new Error("venues.errors.itemNotFound");
    });
  },

  async reset() {
    writeStore(clone(seedVenues));
  },
};

/* --------------------------------------------------------------- http */

function notFoundToNull(promise) {
  return promise.catch((error) => {
    if (error?.status === 404) return null;
    throw error;
  });
}

const httpRepository = {
  async listVenues(type) {
    const query = isVenueType(type) ? `?type=${encodeURIComponent(type)}` : "";
    return apiGet(`/api/venues${query}`);
  },

  async getVenue(type, id) {
    const suffix = isVenueType(type) ? `?type=${encodeURIComponent(type)}` : "";
    return notFoundToNull(
      apiGet(`/api/venues/${encodeURIComponent(id)}${suffix}`)
    );
  },

  async updateVenue(id, patch) {
    return apiPut(`/api/venues/${encodeURIComponent(id)}`, patch);
  },

  async setWorkingHours(id, workingHours) {
    return apiPut(`/api/venues/${encodeURIComponent(id)}/working-hours`, {
      workingHours,
    });
  },

  async setManualOverride(id, manualOverride) {
    return apiPut(`/api/venues/${encodeURIComponent(id)}/status`, {
      override: manualOverride,
    });
  },

  async addCategory(id, name) {
    return apiPost(`/api/venues/${encodeURIComponent(id)}/menu/categories`, { name });
  },

  async updateCategory(id, categoryId, name) {
    return apiPut(
      `/api/venues/${encodeURIComponent(id)}/menu/categories/${encodeURIComponent(categoryId)}`,
      { name }
    );
  },

  async deleteCategory(id, categoryId) {
    return apiDelete(
      `/api/venues/${encodeURIComponent(id)}/menu/categories/${encodeURIComponent(categoryId)}`
    );
  },

  async addItem(id, payload) {
    return apiPost(`/api/venues/${encodeURIComponent(id)}/menu/items`, payload);
  },

  async updateItem(id, itemId, patch) {
    return apiPut(
      `/api/venues/${encodeURIComponent(id)}/menu/items/${encodeURIComponent(itemId)}`,
      patch
    );
  },

  async deleteItem(id, itemId) {
    return apiDelete(
      `/api/venues/${encodeURIComponent(id)}/menu/items/${encodeURIComponent(itemId)}`
    );
  },

  async reset() {
    throw new Error("venues.errors.resetUnsupported");
  },
};

const repository = USE_MOCK ? mockRepository : httpRepository;

/* Public async API — identical shape for both adapters. */

export function listVenues(type) {
  return repository.listVenues(type);
}

export function getVenue(type, id) {
  return repository.getVenue(type, id);
}

export function updateVenue(id, patch) {
  return repository.updateVenue(id, patch);
}

export function setWorkingHours(id, workingHours) {
  return repository.setWorkingHours(id, workingHours);
}

export function setManualOverride(id, manualOverride) {
  return repository.setManualOverride(id, manualOverride);
}

export function addCategory(id, name) {
  return repository.addCategory(id, name);
}

export function updateCategory(id, categoryId, name) {
  return repository.updateCategory(id, categoryId, name);
}

export function deleteCategory(id, categoryId) {
  return repository.deleteCategory(id, categoryId);
}

export function addItem(id, payload) {
  return repository.addItem(id, payload);
}

export function updateItem(id, itemId, patch) {
  return repository.updateItem(id, itemId, patch);
}

export function deleteItem(id, itemId) {
  return repository.deleteItem(id, itemId);
}

/** Test helper — clears the persisted mock state. */
export function resetMockVenues() {
  return repository.reset();
}
