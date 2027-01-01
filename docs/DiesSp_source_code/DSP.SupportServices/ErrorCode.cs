namespace DSP.SupportServices
{
  using System;

  public class DiesSpException : ApplicationException
  {
    public DiesSpException(ErrorCode error) : base(Errors.GetError(error))
    {
      ErrorCode = error;
    }

    public ErrorCode ErrorCode { get; private set; }
  }

  public enum ErrorCode : byte
  {
    NoError = 0,                    // Ошибок нет
    TestConnToFalcon = 1,           // Тест подключения к БД Falcon не пройден.
    TestConnToFalconNullData = 2,   // Тест подключения к БД Falcon вернул нулевые данные.
    NoAcousticData = 3,             // Нет акустических данных
    Packing = 4,                    // ошибка упаковки
    Unpacking = 5,                  // ошибка распаковки
    Unknown = 6,                    // неизвестная ошибка
    BackupRoute = 7,                // ошибка создания резервной копии маршрута
    DbCreateRouteFile = 8,          // Ошибка при создании файла Route.db
    Upload = 9,                     // Ошибка приема данных
    DownloadRoute = 10,             // Ошибка загрузки данных в прибор
    RouteFileNotFound = 11,         // файл маршрута не найден
    RouteFileCorrupt = 12,          // файл маршрута поврежден
    CreateXmlRouteFile = 13,        // Ошибка при создании маршрутного Xml файла
    AssignIndexes = 14,             // Ошибка в расстановке индексов маршрута
    NullData = 15,                  // Нулевые данные
    DbInsertRoute = 16,             // Добавление записи в таблицу 'Route'
    DbInsertEquipment = 17,         // Добавление записи в таблицу 'Equipment'
    DbInsertOperatingCondition = 18,// Добавление записи в таблицу 'Operating Condition'
    DbInsertAssetHierarchy = 19,    // Добавление записи в таблицу 'Asset Hierarchy'
    DbInsertSignal = 20,            // Добавление записи в таблицу 'Signal'
    DbInsertPoint = 21,             // Добавление записи в таблицу 'Point'
    CreateRoutingDirectories = 22,  // Ошибка во время создания маршрутных каталогов
    DbInsertComponent = 23,         // Добавление записи в таблицу 'Component'
    DbInsertMonitoringLocation = 24,// Добавление записи в таблицу 'MonitoringLocation'
    IsArchive = 25,                 // Это архив
    NoData = 26,                    // Нет Данных;
    DirectoryNotFound = 27,         // Не удалось найти часть пути
    IncorrectFileFormat = 28,       // Неверный формат файла
    AccessingDbDies = 29,           // Ошибка доступа к БД ДИЭС, см. лог.
    FileRouteNotFound = 30,         // файл маршрута не найден
    DeviceNotFound = 31,            // прибор не обнаружен
    AccessingFileSys = 32,          // Ошибка доступа файловой системы.
    DbInsertParam = 33,             // Добавление записи в таблицу 'Parameter'
    InvalidCommandParam = 34,       // Неверный параметр команды
    DbCreateDiagFile = 35,          // Ошибка при создании файла CINEMATIC.bin или DIAG_EQUIP.bin
    ReadingBinaryFile = 36,         // Чтение бинарного файла
    WriteBinaryFile = 37,           // Запись бинарного файла
    IsBinary = 38,                  // Это бинарник
    FileNotFound = 39,              // файл не найден
    DbClearRoute = 40,              // Очистка маршрута
  }

  public class Errors
  {
    public static string GetError(ErrorCode code)
    {
      switch (code)
      {
        case ErrorCode.NoError: return "Нет ошибки.";
        case ErrorCode.TestConnToFalcon: return "Тест подключения к БД Falcon не пройден.";
        case ErrorCode.TestConnToFalconNullData: return "Тест подключения к БД Falcon вернул нулевые данные.";
        case ErrorCode.NoAcousticData: return "Нет акустических данных.";
        case ErrorCode.Packing: return "Ошибка упаковки.";
        case ErrorCode.Unpacking: return "Ошибка распаковки.";
        case ErrorCode.BackupRoute: return "Ошибка создания резервной копии маршрута.";
        case ErrorCode.DbCreateRouteFile: return "Ошибка при создании файла Route.db.";
        case ErrorCode.Upload: return "Ошибка приема данных.";
        case ErrorCode.RouteFileNotFound: return "Файл маршрута не найден.";
        case ErrorCode.DownloadRoute: return "Ошибка загрузки данных в прибор.";
        case ErrorCode.RouteFileCorrupt: return "Файл маршрута поврежден.";
        case ErrorCode.CreateXmlRouteFile: return "Ошибка при создании маршрутного Xml файла.";
        case ErrorCode.AssignIndexes: return "Ошибка в расстановке индексов маршрута.";
        case ErrorCode.NullData: return "Нулевые данные.";
        case ErrorCode.DbInsertRoute: return "Добавление записи в таблицу 'Route'.";
        case ErrorCode.DbInsertEquipment: return "Добавление записи в таблицу 'Equipment'.";
        case ErrorCode.DbInsertOperatingCondition: return "Добавление записи в таблицу 'Operating Condition'.";
        case ErrorCode.DbInsertAssetHierarchy: return "Добавление записи в таблицу 'Asset Hierarchy'.";
        case ErrorCode.DbInsertSignal: return "Добавление записи в таблицу 'Signal'.";
        case ErrorCode.DbInsertPoint: return "Добавление записи в таблицу 'Point'.";
        case ErrorCode.CreateRoutingDirectories: return "Ошибка во время создания маршрутных каталогов.";
        case ErrorCode.DbInsertComponent: return "Добавление записи в таблицу 'Component'.";
        case ErrorCode.DbInsertMonitoringLocation: return "Добавление записи в таблицу 'Monitoring Location'.";
        case ErrorCode.IsArchive: return "Загрузка архива.";
        case ErrorCode.NoData: return "Нет данных.";
        case ErrorCode.DirectoryNotFound: return "Не удалось найти часть пути.";
        case ErrorCode.IncorrectFileFormat: return "Неверный формат файла.";
        case ErrorCode.AccessingDbDies: return "Ошибка доступа к БД ДИЭС.";
        case ErrorCode.FileRouteNotFound: return "Файл маршрута не найден.";
        case ErrorCode.DeviceNotFound: return "Прибор не обнаружен.";
        case ErrorCode.AccessingFileSys: return "Ошибка доступа файловой системы.";
        case ErrorCode.DbInsertParam: return "Добавление записи в таблицу 'Parameter'.";
        case ErrorCode.InvalidCommandParam: return "Неверный параметр команды.";
        case ErrorCode.DbCreateDiagFile: return "Ошибка при создании файла CINEMATIC*.bin или DIAG_EQUIP*.bin.";
        case ErrorCode.ReadingBinaryFile: return "Чтение бинарного файла.";
        case ErrorCode.WriteBinaryFile: return "Запись бинарного файла.";
        case ErrorCode.IsBinary: return "Загрузка бинарного файла.";
        case ErrorCode.FileNotFound: return "Файл не найден.";
        case ErrorCode.DbClearRoute: return "Очистка маршрута Falcon.";
        /*case ErrorCode.Unknown:*/
        default: return "Неизвестная ошибка.";
      }
    }

    public static string GetError(DiesSpException ex)
    {
      return GetError(ex.ErrorCode);
    }
  }
}