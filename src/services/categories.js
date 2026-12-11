import api from "./api";

export async function getCategories() {
  const response = await api.get("/api/v1/categories");
  const data = response.data;
  let rawCategories = [];
  if (Array.isArray(data)) {
    rawCategories = data;
  } else if (data.categories) {
    rawCategories = data.categories;
  }
  return rawCategories.map((item) => {
    if (item.attributes) {
      return {
        id: item.attributes.id || item.id,
        ...item.attributes,
      };
    }
    return item;
  });
}

export async function createCategory(name) {
  const response = await api.post("/api/v1/categories", {
    category: { name },
  });
  const resData = response.data;
  let newCategory = null;
  if (resData.category) {
    newCategory = resData.category;
  } else if (resData.attributes) {
    newCategory = {
      id: resData.attributes.id || resData.id,
      ...resData.attributes,
    };
  } else {
    newCategory = resData;
  }
  if (newCategory.attributes) {
    newCategory = {
      id: newCategory.attributes.id || newCategory.id,
      ...newCategory.attributes,
    };
  }
  return newCategory;
}

export async function updateCategory(id, name) {
  const response = await api.put(`/api/v1/categories/${id}`, {
    id,
    name,
    category: {
      id,
      name,
    },
  });
  const resData = response.data;
  let updatedCategory = null;
  if (resData.category) {
    updatedCategory = resData.category;
  } else if (resData.attributes) {
    updatedCategory = {
      id: resData.attributes.id || resData.id,
      ...resData.attributes,
    };
  } else {
    updatedCategory = resData;
  }
  if (updatedCategory.attributes) {
    updatedCategory = {
      id: updatedCategory.attributes.id || updatedCategory.id,
      ...updatedCategory.attributes,
    };
  }
  return updatedCategory;
}

export async function deleteCategory(id) {
  await api.delete(`/api/v1/categories/${id}`);
}
