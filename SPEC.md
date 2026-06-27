# Enterprise Dashboard - Architecture & Specifications

## 1. System Architecture
The Enterprise Dashboard utilizes a **Backend-for-Frontend (BFF)** pattern intertwined with a hybrid language approach to maximize performance across different computational needs.

### 1.1 Architectural Layers
* **API Gateway / Controller (Node.js):** Found in the `api/` directory. Handles all incoming HTTP requests, route definitions, middleware (authentication, rate limiting), and simple CRUD operations.
* **Processing Engine (Python):** Found in `main.py` and `server.py`. Handles CPU-intensive tasks such as generating large reports, complex mathematical modeling, or AI integrations.
* **Service Layer:** Found in `services/`. Abstracts the business logic away from the controllers, making the codebase highly testable.

## 2. Mock Data Flow & Integration
Currently, the system uses in-memory JSON data or local filesystem caches (`output/`, `checkpoint.json`) to simulate database responses.

### 2.1 Transitioning to a Real Database
To make this system production-ready with real data:
1. **Node.js:** Integrate an ORM like Prisma or Sequelize. Replace the mock data arrays in `services/` with async database queries.
2. **Python:** Integrate SQLAlchemy or motor (for MongoDB). 
3. Update `.env` with real database URIs.
4. Ensure both Node.js and Python servers are connected to a shared cache (like Redis) if session state needs to be shared.

## 3. Known Limitations & Error Scenarios

| Error Scenario | Potential Cause | Suggested Solution |
| :--- | :--- | :--- |
| **Port Conflicts** | Both Node.js and Python servers might try to bind to the same default port (e.g., 3000 or 8080). | Explicitly define `PORT=3000` for Node and `PYTHON_PORT=8000` in the `.env` file, and update server startup scripts. |
| **IPC (Inter-Process Communication) Failure** | If Node.js attempts to call a Python microservice that is down. | Implement a robust retry mechanism (exponential backoff) and a circuit breaker pattern in the Node.js service layer. |
| **Memory Leaks in Python** | Processing extremely large mocked datasets in memory without garbage collection. | Batch process data in chunks and utilize generators instead of loading full lists into memory. |

## 4. Security Posture
Even though this is a mock implementation, the structure supports enterprise-grade security:
* **CORS:** Configured in Express to restrict origins.
* **Environment Variables:** Strictly separated using `dotenv`, ensuring no secrets are hardcoded in source files.
* **Audit Logs:** `audit.log` tracks "who did what and when", a critical requirement for SOC2 or HIPAA compliance.

## 5. Future Scalability
* **Dockerization:** Containerize both the Node.js and Python environments using `docker-compose` for easier deployment to orchestration platforms like Kubernetes.
* **Message Broker:** Introduce RabbitMQ or Apache Kafka between the Node.js API and the Python workers for truly decoupled, asynchronous task processing.
