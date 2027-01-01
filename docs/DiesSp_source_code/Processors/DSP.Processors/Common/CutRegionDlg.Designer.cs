namespace DSP.Processors.Common
{
  partial class CutRegionDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelInterval;
      System.Windows.Forms.Label labelRegionSize;
      System.Windows.Forms.Label labelTo;
      this.numLeftPoint = new System.Windows.Forms.NumericUpDown();
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.cbRegionSize = new System.Windows.Forms.ComboBox();
      this.chbFixRight = new System.Windows.Forms.CheckBox();
      this.numRegionSize = new System.Windows.Forms.NumericUpDown();
      this.numRightPoint = new System.Windows.Forms.NumericUpDown();
      labelInterval = new System.Windows.Forms.Label();
      labelRegionSize = new System.Windows.Forms.Label();
      labelTo = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numLeftPoint)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRegionSize)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRightPoint)).BeginInit();
      this.SuspendLayout();
      // 
      // labelInterval
      // 
      labelInterval.AutoSize = true;
      labelInterval.Location = new System.Drawing.Point(13, 18);
      labelInterval.Name = "labelInterval";
      labelInterval.Size = new System.Drawing.Size(47, 13);
      labelInterval.TabIndex = 0;
      labelInterval.Text = "Начало:";
      // 
      // labelRegionSize
      // 
      labelRegionSize.AutoSize = true;
      labelRegionSize.Location = new System.Drawing.Point(17, 77);
      labelRegionSize.Name = "labelRegionSize";
      labelRegionSize.Size = new System.Drawing.Size(43, 13);
      labelRegionSize.TabIndex = 5;
      labelRegionSize.Text = "Длина:";
      // 
      // labelTo
      // 
      labelTo.AutoSize = true;
      labelTo.Location = new System.Drawing.Point(19, 47);
      labelTo.Name = "labelTo";
      labelTo.Size = new System.Drawing.Size(41, 13);
      labelTo.TabIndex = 2;
      labelTo.Text = "Конец:";
      // 
      // numLeftPoint
      // 
      this.numLeftPoint.Location = new System.Drawing.Point(67, 16);
      this.numLeftPoint.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numLeftPoint.Name = "numLeftPoint";
      this.numLeftPoint.Size = new System.Drawing.Size(80, 20);
      this.numLeftPoint.TabIndex = 1;
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 106);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 9;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 106);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 8;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // cbRegionSize
      // 
      this.cbRegionSize.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbRegionSize.DropDownWidth = 70;
      this.cbRegionSize.FormatString = "N0";
      this.cbRegionSize.FormattingEnabled = true;
      this.cbRegionSize.Location = new System.Drawing.Point(130, 74);
      this.cbRegionSize.Name = "cbRegionSize";
      this.cbRegionSize.Size = new System.Drawing.Size(17, 21);
      this.cbRegionSize.TabIndex = 7;
      // 
      // chbFixRight
      // 
      this.chbFixRight.AutoSize = true;
      this.chbFixRight.Location = new System.Drawing.Point(155, 47);
      this.chbFixRight.Name = "chbFixRight";
      this.chbFixRight.Size = new System.Drawing.Size(96, 17);
      this.chbFixRight.TabIndex = 4;
      this.chbFixRight.Text = "Фиксировать";
      this.chbFixRight.UseVisualStyleBackColor = true;
      // 
      // numRegionSize
      // 
      this.numRegionSize.Location = new System.Drawing.Point(67, 75);
      this.numRegionSize.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numRegionSize.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numRegionSize.Name = "numRegionSize";
      this.numRegionSize.Size = new System.Drawing.Size(62, 20);
      this.numRegionSize.TabIndex = 6;
      this.numRegionSize.Value = new decimal(new int[] {
            1600,
            0,
            0,
            0});
      // 
      // numRightPoint
      // 
      this.numRightPoint.Location = new System.Drawing.Point(67, 45);
      this.numRightPoint.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numRightPoint.Name = "numRightPoint";
      this.numRightPoint.Size = new System.Drawing.Size(80, 20);
      this.numRightPoint.TabIndex = 3;
      this.numRightPoint.Value = new decimal(new int[] {
            1600,
            0,
            0,
            0});
      // 
      // CutRegionDlg
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 145);
      this.Controls.Add(this.numRightPoint);
      this.Controls.Add(this.numRegionSize);
      this.Controls.Add(this.chbFixRight);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.Controls.Add(labelTo);
      this.Controls.Add(labelInterval);
      this.Controls.Add(this.cbRegionSize);
      this.Controls.Add(labelRegionSize);
      this.Controls.Add(this.numLeftPoint);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "CutRegionDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Вырезание области";
      this.Load += new System.EventHandler(this.CutSignalRegionDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numLeftPoint)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRegionSize)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numRightPoint)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.NumericUpDown numLeftPoint;
    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.ComboBox cbRegionSize;
    private System.Windows.Forms.CheckBox chbFixRight;
    private System.Windows.Forms.NumericUpDown numRegionSize;
    private System.Windows.Forms.NumericUpDown numRightPoint;
  }
}