using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;

namespace DSP.Calculation
{
  /// <summary> Обработка спрайт-листа иконок сборок </summary>
  public static class IconHelper
  {
    #region Consts
    public const int IconSize = 16; // размер одной иконки
    #endregion

    #region Fields
    private static List<Image> _imgList; // список иконок
    #endregion

    #region Properties
    /// <summary> Список иконок из спрайт-листа </summary>
    public static List<Image> ImageList { get { return _imgList ?? (_imgList = CreateImageList()); } }

    /// <summary> Количество иконок </summary>
    public static int ImageCount { get { return ImageList.Count; } }
    #endregion

    #region Methods
    /// <summary> Получение иконки по ее номеру в спрайт-листе </summary>
    /// <param name="imageIndex">Индекс иконки</param>
    /// <returns>Иконка</returns>
    public static Image GetImageAt(int imageIndex)
    {
      var images = ImageList;
      return (images.Count > 0 || imageIndex < images.Count) ?
        images[imageIndex] :
        Properties.Resources.DefaultIcon;
    }

    /// <summary> Создание списка иконок из спрайт-листа  </summary>
    private static List<Image> CreateImageList()
    {
      var imgList = new List<Image>();
      var iconImages = Properties.Resources.IconImages;
      var lastIconPos = iconImages.Width - IconSize + 1;  // позиция последней иконки
      for (var pos = 0; pos < lastIconPos; pos += IconSize)
        imgList.Add(iconImages.Clone(new Rectangle(pos, 0, IconSize, IconSize), PixelFormat.DontCare));
      return imgList;
    }
    #endregion
  }
}
