# DAKSS — Official Database Schema (Draft for Team Approval)

**Project:** Digital Arrival and Knowledge-Sharing System  
**Database:** Firebase Realtime Database  
**Authentication:** Firebase Authentication — Email/Password  
**Schema Owner:** Member 2 — Backend/Firebase  
**Status:** Draft — Pending Team Approval

---

## 1. General Rules

1. All members must use the same approved database paths and field names.
2. Firebase Authentication handles staff login.
3. Staff records are stored using the Firebase Authentication UID.
4. Commuters can access public information without staff login.
5. RFID UID identifies a registered vehicle.
6. Only the trusted backend processes arrival and departure transactions.
7. ESP32 sends the RFID UID and terminal ID to the backend. It must not directly modify queues, incoming records, or logs.
8. All timestamps use Unix milliseconds.
9. Firebase Admin SDK credentials must never be placed in frontend JavaScript or ESP32 code.
10. Restricted operations must be validated by a trusted backend. Frontend role checks alone are not sufficient security.

## 2. Staff

**Database Path:** `staff/{authUID}`

| Field | Description |
|---|---|
| staffId | Staff identification number |
| displayName | Staff member's display name |
| role | Driver, Operator, or Admin |
| active | status: "active" or "inactive" |

Allowed roles:

- `Driver`
- `Operator`
- `Admin`

### Staff Account Management

1. The initial Admin account is created manually by the project developer through Firebase Authentication.
2. The initial Admin receives an Admin profile under `staff/{authUID}`.
3. Admins can create and manage Driver and Operator accounts.
4. Drivers and Operators cannot create their own staff accounts.
5. Commuters do not need accounts or login access.
6. Staff passwords are managed by Firebase Authentication and must never be stored in the `staff` database node.
7. Admin account creation and management must use a trusted backend with appropriate permissions.

The Firebase Authentication UID is the database key.

**Example:**

`staff/{authUID}`

```json
{
  "staffId": "ADM-001",
  "displayName": "System Administrator",
  "role": "Admin",
  "status": "active"
}
```

## 3. Vehicles

**Database Path:** `vehicles/{cardUID}`

The RFID card UID is the vehicle record key.

| Field | Description |
|---|---|
| plate | Vehicle plate number |
| type | Vehicle type |
| route | Assigned route |
| capacity | Passenger capacity |
| driver | Firebase Authentication UID of the assigned driver; null if unassigned |
| status | Current vehicle status |
| currentTerminalId | Current terminal when the vehicle is at a terminal |
| destinationTerminalId | Destination terminal while travelling |
| seatStatus | Available seat category |
| lastTap | Timestamp of the last successfully processed RFID tap |
| active | Whether the vehicle is active |

The `driver` field references `staff/{authUID}`.

Allowed vehicle statuses:

- `at_terminal`
- `in_transit`
- `out_of_service`

Allowed seat statuses:

- `many`
- `few`
- `full`

### Vehicle Rules

1. The RFID UID must be registered before a scan can produce a successful transaction.
2. Unknown or inactive vehicles must be rejected.
3. A vehicle assigned to a driver stores that driver's Firebase Authentication UID.
4. When a vehicle is travelling, `currentTerminalId` may be null and `destinationTerminalId` identifies its destination.
5. When a vehicle arrives, its `currentTerminalId` is updated to the destination terminal.

### Public Vehicle Information

Path: `publicVehicles/{cardUID}`

Purpose: Stores vehicle information that can safely be displayed to commuters and the public departure board.

Fields:
- `plate`: Vehicle plate number.
- `type`: Vehicle type.
- `route`: Assigned route.
- `seatStatus`: Available seat status (`many`, `few`, `full`).
- `status`: Public vehicle status (`at_terminal`, `in_transit`, `out_of_service`).
- `currentTerminalId`: Current terminal, or null while in transit.
- `destinationTerminalId`: Destination terminal, or null when not applicable.
- `lastUpdated`: Timestamp of the latest public information update.

Rules:
1. Public users may read public vehicle information without logging in.
2. Public users must never write or modify these records.
3. Only trusted backend processes may create or update public vehicle information.
4. Private information, including driver Firebase UIDs and internal staff details, must never be copied into this section.
5. The backend must synchronize this section whenever relevant vehicle information changes.
6. Public vehicle information must remain consistent with the authoritative `vehicles/{cardUID}` record.

## 4. Terminals

**Database Paths:**

- `terminals/terminalA`
- `terminals/terminalB`

Terminal identifiers must always be:

- `terminalA`
- `terminalB`

Terminal A is the physical RFID terminal for the prototype.

Terminal B is simulated through the website unless the hardware arrangement changes.

## 5. Queue

**Database Path:** `queue/{terminalId}/{queueRecordId}`

| Field | Description |
|---|---|
| uid | Vehicle RFID UID |
| plate | Vehicle plate number |
| route | Vehicle route |
| arrivalTime | Actual arrival timestamp |
| queueNumber | Position in the queue |
| seatStatus | Available seat category |

### Queue Rules

1. Queue record IDs use Firebase automatically generated push IDs.
2. Each valid vehicle arrival creates a new unique queue record.
3. The same approach applies to Terminal A and Terminal B.
4. A vehicle should have only one active queue record at its current terminal.
5. When a vehicle departs, its active queue record is removed from the origin terminal.
6. When it arrives at the destination, a new queue record is created there.
7. The backend is responsible for assigning and maintaining queue numbers.

## 6. Incoming Vehicles

**Database Path:** `incoming/{terminalId}/{incomingRecordId}`

The terminal ID represents the vehicle's destination terminal.

| Field | Description |
|---|---|
| uid | Vehicle RFID UID |
| plate | Vehicle plate number |
| route | Vehicle route |
| fromTerminal | Departure terminal |
| destinationTerminal | Expected arrival terminal |
| departureTime | Actual departure timestamp |
| expectedArrival | Estimated arrival timestamp |
| estimatedTravelTimeMinutes | Configured travel duration |
| status | Incoming record status |
| actualArrival | Actual arrival timestamp; null until arrival |

Allowed incoming record statuses:

- `incoming`
- `completed`

### Incoming Record Rules

1. A valid departure creates an incoming record under the destination terminal.
2. The incoming record remains active while the vehicle is travelling.
3. When the vehicle arrives, the backend changes its status to `completed`.
4. The backend records the actual arrival timestamp in `actualArrival`.
5. Completed records are retained in Firebase for historical reference.
6. Completed records must be excluded from the active incoming vehicle list.

## 7. Logs

**Database Path:** `logs/{logId}`

| Field | Description |
|---|---|
| uid | Vehicle RFID UID |
| plate | Vehicle plate number |
| terminalId | Terminal where the event occurred |
| type | Arrival or departure |
| timestamp | Event timestamp |
| method | RFID or manual |
| recordedBy | User or system reference responsible for the event |
| reason: string (optional; required for manual dispatch)|

Allowed event types:

- `arrival`
- `departure`

Allowed methods:

- `rfid`
- `manual`

### Logging Rules

1. Successfully processed arrivals and departures must create logs.
2. Invalid and duplicate RFID taps must not create successful transaction logs.
3. RFID transactions should identify the system as the recorder.
4. Manual transactions should identify the authenticated staff member responsible.
5. Logs should be retained for monitoring and historical reference.

## 8. Settings

**Database Path:** `settings/`

```text
settings/
  travelTimeMinutes/
    terminalA_to_terminalB: 130
    terminalB_to_terminalA: 130

  duplicateTapSeconds: 5
```

### Settings Rules

1. The initial travel duration is 130 minutes in both directions.
2. The Operator can configure each direction independently.
3. The backend uses the correct direction-specific duration when calculating ETA.
4. The duplicate tap protection window is initially five seconds.
5. Only authorized staff operations can modify system settings.

## 9. Fares

**Root Database Path:** `fares/`

Six editable fare amounts are required.

### Terminal A to Terminal B

- Regular
- Student
- Senior

### Terminal B to Terminal A

- Regular
- Student
- Senior

Proposed database paths:

- `fares/terminalA_to_terminalB/regular`
- `fares/terminalA_to_terminalB/student`
- `fares/terminalA_to_terminalB/senior`
- `fares/terminalB_to_terminalA/regular`
- `fares/terminalB_to_terminalA/student`
- `fares/terminalB_to_terminalA/senior`

Each fare record contains:

| Field | Description |
|---|---|
| amount | Fare amount |
| currency | Currency code |
| lastUpdated | Last update timestamp |
| updatedBy | Staff UID responsible for the update |

Currency: `PHP`

Actual fare amounts must be supplied or approved by the transport operator. Do not invent actual fares.

## 10. Announcements

**Database Path:** `announcements/{announcementId}`

| Field | Description |
|---|---|
| message | Announcement content |
| type | Announcement category |
| terminalId | Related terminal, if applicable |
| timestamp | Creation timestamp |
| createdBy | Staff UID responsible for the announcement |
| active | Whether the announcement is active |

Allowed announcement types:

- `delay`
- `cancel`
- `info`

Announcements may apply to one terminal or both terminals.

## 11. RFID Processing Rules

The trusted backend function `processTap()` must:

1. Receive the RFID UID and terminal ID.
2. Find the registered vehicle.
3. Reject unknown or inactive vehicles.
4. Check whether the tap is a duplicate within five seconds.
5. Check the vehicle's current status and terminal.
6. Determine whether the scan represents a valid departure or arrival.
7. Reject wrong-terminal transactions.
8. Update vehicle status and terminal information.
9. Update queue and incoming records.
10. Create the appropriate event log.
11. Calculate ETA after a valid departure.
12. Update `lastTap` only after a successful transaction.

### Departure Processing

A departure is valid when the vehicle is at the terminal where it is scanned.

The backend must:

1. Confirm that the vehicle status is `at_terminal`.
2. Confirm that its current terminal matches the scanning terminal.
3. Set its status to `in_transit`.
4. Record the origin and destination terminals.
5. Remove the vehicle from its origin queue.
6. Create an incoming record under its destination terminal.
7. Calculate the expected arrival time.
8. Create a departure log.

### Arrival Processing

An arrival is valid when the vehicle is travelling and the scanning terminal matches its destination.

The backend must:

1. Confirm that the vehicle status is `in_transit`.
2. Confirm that the scanning terminal matches its destination.
3. Set its status to `at_terminal`.
4. Update its current terminal.
5. Add the vehicle to the destination queue.
6. Mark its incoming record as `completed`.
7. Record the actual arrival timestamp.
8. Create an arrival log.

### Duplicate and Invalid Scan Rules

- Duplicate taps within five seconds must be rejected.
- Wrong-terminal scans must be rejected.
- Unknown RFID UIDs must be rejected.
- Inactive vehicles must be rejected.
- Invalid and duplicate taps must not change the vehicle's status or `lastTap`.
- Only successfully processed transactions update `lastTap`.

### ETA Formula

```text
expectedArrival =
departureTime + (travelTimeMinutes * 60,000)
```

ETA is an estimate based on the configured travel duration. It is not GPS tracking or live traffic information.

## 12. Required Backend Functions

Member 2 is responsible for providing these shared functions:

- `processTap()`
- `registerVehicle()`
- `recordArrival()`
- `recordDeparture()`
- `updateSeatStatus()`
- `postAnnouncement()`
- `updateFare()`
- `updateTravelTime()`
- `recordManualDispatch()`

These operations must be validated by a trusted backend.

Frontend role checks alone are not sufficient security.

### ESP32 and Backend Communication

The agreed system architecture is:

```text
RC522 RFID Reader
       |
       v
     ESP32
       |
       | Sends RFID UID and terminal ID
       v
Backend Processing Endpoint
       |
       | Validates and processes the scan
       v
Firebase Realtime Database
       |
       | Realtime database updates
       v
DAKSS Website and Dashboards
```

Communication rules:

1. The RC522 RFID reader reads the vehicle's RFID UID.
2. ESP32 sends the RFID UID and terminal ID to a backend processing endpoint.
3. The backend validates and processes the scan.
4. The backend determines whether the scan represents arrival or departure.
5. The backend updates Firebase Realtime Database.
6. The website receives database updates in real time.

ESP32 must not directly decide arrival or departure and must not independently write queue, incoming, or transaction log records.

The exact request and response format must be agreed upon by Members 1 and 2 before final hardware integration.

Never place Firebase Admin SDK credentials in ESP32 code or frontend JavaScript.

### Manual Dispatch Rules (Operator-Authorized)

Manual dispatch is an exceptional alternative when a driver forgets to scan their RFID or cannot complete the scan before departure.

**Permissions**
- Only authenticated, active Operators and Admins may perform manual dispatch.
- Admin approval is not required for each manual dispatch.
- Drivers cannot manually dispatch their own vehicles.

**Validation**
- The selected vehicle must exist and be active.
- The vehicle must currently have status `at_terminal`.
- The vehicle must be departing from its recorded current terminal.
- The destination must be the other valid terminal.
- The system must verify that the vehicle is eligible to depart before processing.

**Required records**
- Vehicle RFID UID
- Plate number
- Origin terminal
- Destination terminal
- Departure timestamp
- Expected arrival timestamp
- Estimated travel duration
- Operator's Firebase Authentication UID (`recordedBy`)
- Reason for manual dispatch
- Method: `manual`

**Processing**
1. Validate the Operator's identity and permissions.
2. Validate the vehicle and its current status.
3. Record the departure.
4. Update the vehicle status to `in_transit`.
5. Remove the vehicle's active queue record.
6. Create an incoming vehicle record at the destination terminal.
7. Calculate the expected arrival using the configured travel duration.
8. Create a departure log with `method: manual`.
9. Preserve the Operator's identity and reason for auditing.

Manual dispatch must use the same trusted backend validation and database updates as a successful RFID departure.

**Audit requirement**

Every manual dispatch must be traceable to the Operator who performed it. Manual dispatch records must never be represented as RFID scans.

## Role-Based Access Permissions

### 1. Admin
- Manage staff accounts and staff roles.
- Create, edit, and deactivate vehicle records.
- View and manage all operational records.
- Manage fares, announcements, and system settings.
- View all system logs.

### 2. Operator
- Manage terminal operations and queues.
- Manage incoming vehicle records and operational information.
- Update vehicle seat availability.
- Manage fares, announcements, and configured travel durations.
- Perform manual dispatch without individual Admin approval when a driver forgets to scan RFID.
- Must provide a reason for every manual dispatch.
- Cannot create, edit, or deactivate vehicle records.
- Cannot manage staff accounts or roles.

### 3. Driver
- View assigned vehicle and relevant trip information.
- View departure, arrival, and terminal information.
- Cannot manually dispatch vehicles.
- Cannot manage vehicle records, staff accounts, or system settings.

### 4. Commuter
- No account or login required.
- View public departure boards, vehicle availability, fares, announcements, and relevant terminal information.
- Cannot access restricted staff information or administrative functions.

### General Security Requirements
- Only authenticated and active staff members may access restricted staff functions.
- Role permissions must be enforced by trusted backend logic and Firebase Security Rules.
- Hiding buttons or pages in the website is not sufficient security.
- Manual dispatch must always create an auditable record identifying the responsible Operator.

## 13. Pending Team Decisions

The following details still require confirmation before the schema is treated as final:

1. Exact backend hosting and ESP32 communication format, including endpoint authentication and request/response fields.
2. Actual fare amounts supplied or approved by the transport operator.
3. Queue numbering policy, including how queue numbers are assigned and reset.
4. Staff account password setup and reset process.

The following decisions have already been agreed upon and are no longer pending:

- Driver assignment uses Firebase Authentication UID.
- Travel durations are configured separately for each direction, initially 130 minutes each.
- Incoming records are marked `completed` rather than deleted.
- Queue records use Firebase-generated push IDs.
- Admin manages Driver and Operator accounts; the initial Admin is provisioned manually.
- ESP32 communicates with a trusted backend endpoint.

## 14. Approval

This document is the proposed shared database contract for DAKSS.

Members 1, 3, 4, and 5 must review it before integration.

No member should independently rename approved database paths or fields.

All frontend pages, hardware communication, and backend functions must follow the approved schema.

**Schema Status:** Draft — Pending Team Approval.