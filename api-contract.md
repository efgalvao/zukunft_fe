# API Contract - Categorias (Fatia 2)

## Visão Geral
Esta seção documenta a API REST para gerenciamento de **Categorias** do sistema Zukunft.

## Base URL
`/api/v1`

## Autenticação
Todos os endpoints exigem autenticação via token JWT fornecido pelo Devise-JWT no header da requisição:
```http
Authorization: Bearer <seu_token_jwt>
```

---

## Endpoints

### 1. Listar Categorias
Retorna todas as categorias pertencentes ao usuário autenticado (`current_user`), ordenadas por nome.

- **Método**: `GET`
- **URL**: `/api/v1/categories`
- **Headers**:
  - `Authorization: Bearer <token>`
- **Response Success (200 OK)**:
  ```json
  [
    {
      "id": "1",
      "type": "category",
      "attributes": {
        "id": 1,
        "name": "Alimentação"
      }
    },
    {
      "id": "2",
      "type": "category",
      "attributes": {
        "id": 2,
        "name": "Transporte"
      }
    }
  ]
  ```
- **Response Error (401 Unauthorized)**:
  ```json
  {
    "error": "You need to sign in or sign up before continuing."
  }
  ```

---

### 2. Criar Categoria
Cria uma nova categoria associada ao usuário autenticado.

- **Método**: `POST`
- **URL**: `/api/v1/categories`
- **Headers**:
  - `Authorization: Bearer <token>`
  - `Content-Type: application/json`
- **Request Body**:
  ```json
  {
    "category": {
      "name": "Lazer"
    }
  }
  ```
- **Response Success (201 Created)**:
  ```json
  {
    "id": "3",
    "type": "category",
    "attributes": {
      "id": 3,
      "name": "Lazer"
    }
  }
  ```
- **Response Error (422 Unprocessable Entity)**:
  ```json
  {
    "error": "Name can't be blank"
  }
  ```

---

### 3. Exibir Categoria
Exibe os detalhes de uma categoria específica do usuário autenticado.

- **Método**: `GET`
- **URL**: `/api/v1/categories/:id`
- **Headers**:
  - `Authorization: Bearer <token>`
- **Response Success (200 OK)**:
  ```json
  {
    "id": "1",
    "type": "category",
    "attributes": {
      "id": 1,
      "name": "Alimentação"
    }
  }
  ```
- **Response Error (404 Not Found)**:
  ```json
  {
    "error": "Not Found"
  }
  ```

---

### 4. Atualizar Categoria
Atualiza uma categoria existente pertencente ao usuário autenticado.

- **Método**: `PATCH` / `PUT`
- **URL**: `/api/v1/categories/:id`
- **Headers**:
  - `Authorization: Bearer <token>`
  - `Content-Type: application/json`
- **Request Body**:
  ```json
  {
    "category": {
      "name": "Alimentação e Supermercado"
    }
  }
  ```
- **Response Success (200 OK)**:
  ```json
  {
    "id": "1",
    "type": "category",
    "attributes": {
      "id": 1,
      "name": "Alimentação e Supermercado"
    }
  }
  ```
- **Response Error (422 Unprocessable Entity)**:
  ```json
  {
    "error": "Name can't be blank"
  }
  ```
- **Response Error (404 Not Found)**:
  ```json
  {
    "error": "Not Found"
  }
  ```

---

### 5. Remover Categoria
Remove uma categoria do usuário autenticado.

- **Método**: `DELETE`
- **URL**: `/api/v1/categories/:id`
- **Headers**:
  - `Authorization: Bearer <token>`
- **Response Success (204 No Content)**:
  *(Sem corpo de resposta)*
- **Response Error (404 Not Found)**:
  ```json
  {
    "error": "Not Found"
  }
  ```
