using Guardant;

namespace DSP.SupportServices
{
  public static class GrdErrorExtensions
  {
    public static string GetErrorText(this GrdE e)
    {
      switch (e)
      {
        case GrdE.OK :                    return "Успешно завершено";
        case GrdE.DongleNotFound:         return "Ключ не найден";
        case GrdE.AddressTooBig:          return "Адрес слишком длинный";
        case GrdE.InvalidCommand:         return "Неверная команда";
        case GrdE.VerifyError:            return "Ошибка верификации";
        case GrdE.Internal:               return "Внутренняя ошибка";
        case GrdE.VersionTooOld:          return "Устаревшая версия";
        case GrdE.BadDriver:              return "Ошибка драйвера";
        case GrdE.NeedLogin:              return "Требуется авторизация";
        case GrdE.NeedLogout:             return "Требуется выйти из системы";
        case GrdE.DongleLocked:           return "Ключ заблокирован";
        case GrdE.DriverBusy:             return "Драйвер занят";
        case GrdE.AccessDenied:           return "Доступ запрещен";
        case GrdE.DongleBusy:             return "Устройство занято";
        case GrdE.InvalidArg:             return "Неверный аргумент";
        case GrdE.MemoryAllocation:       return "Ошибка выделения памяти";
        case GrdE.InvalidHandle:          return "Неверное устройство";
        case GrdE.SystemDataCorrupted:    return "Системные данные повреждены";
        case GrdE.InvalidData:            return "Некорректные данные";
        case GrdE.InvalidPublicKey:       return "Неверный пользовательский код";
        case GrdE.InvalidDigitalSign:     return "Неверная цифровая подпись";
        case GrdE.InvalidSessionKey:      return "Неверный сессионный ключ";
        case GrdE.SessionKeyTooOld:       return "Сессионный ключ устарел";
        case GrdE.NeedInitialization:     return "Требуется инициализация";
        case GrdE.UnableToCreateIniFile:  return "Невозможно создать конфигурационный файл";
        case GrdE.NotFoundFunction:       return "Функция не найдена";
        case GrdE.NotFoundDLL:            return "Библиотека не найдена";
        default:                          return "Неопознанная ошибка";
      }
    }

    public static string GetErrorText(this GrdException ex)
    {
      return ex.GrdError.GetErrorText();
    }
  }
}
